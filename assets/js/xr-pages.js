// In een VR-bril is de gewone pagina niet te zien. Daarom worden de teksten hier op kaarten getekend (canvas).
// De inhoud komt uit <project>/index.html en contact/index.html, net als bij de bladzijden in world.js.

const PX = 1000;                                   // beeldpunten per meter
const FONT = 'Lexend, system-ui, sans-serif';
const TAU = Math.PI * 2;

// Grootte in millimeters op ongeveer 1,9 meter afstand: [letter, regel, dikte, ruimte erboven]
const TYPE = {
  h1: [118, 124, 600, 0], h2: [58, 68, 600, 0], h3: [46, 56, 600, 0], lead: [44, 62, 400, 34], state: [40, 54, 500, 30],
  p: [39, 57, 400, 24], li: [39, 55, 400, 18], note: [32, 46, 400, 26], link: [40, 54, 500, 30], name: [54, 60, 500, 0], small: [34, 44, 400, 6],
};
const clean = (s) => s.replace(/\s+/g, ' ').trim();
// Links openen we niet in de bril; het adres staat er gewoon bij.
const spoken = (n) => { const c = n.cloneNode(true); c.querySelectorAll('a[href^="http"]').forEach((a) => a.append(` (${address(a)})`)); return clean(c.textContent); };
const address = (a) => a.href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

// Van HTML naar een lijst met stukjes tekst.
function blocks(nodes) {
  const out = [];
  for (const n of nodes) {
    if (n.nodeType !== 1 || n.matches('img,figure,video,form,script')) continue;
    const kind = n.localName, web = [...n.querySelectorAll('a[href^="http"]')];
    if (n.matches('.go')) web.forEach((a) => out.push(['link', `${clean(a.textContent)}: ${address(a)}`]));
    else if (kind === 'ul') n.querySelectorAll('li').forEach((li) => out.push(['li', spoken(li)]));
    else if (TYPE[kind]) out.push([['lead', 'state', 'note'].find((c) => n.classList.contains(c)) || kind, spoken(n)]);
  }
  return out;
}

const pen = document.createElement('canvas').getContext('2d');
const font = (g, [size, , weight], k = 1) => { g.font = `${weight} ${size * k}px ${FONT}`; };
function wrap(text, type, width) {
  font(pen, type);
  const lines = [''];
  for (const w of text.split(' ')) {
    const l = lines[lines.length - 1], next = l ? `${l} ${w}` : w;
    if (l && pen.measureText(next).width > width) lines.push(w); else lines[lines.length - 1] = next;
  }
  return lines;
}

// Een kaart met tekst. look: paper (de bladzijde), field (gekleurde tekst op donker) of plain (los in de ruimte).
export function card(list, { width = 0.94, look = 'paper', color = '#14161c', accent = '#1c43c4', mark = accent, align = 'left', fixed = 0, pad = look === 'plain' ? 24 : 62 } = {}) {
  const W = Math.round(width * PX), room = W - pad * 2;
  let y = pad;
  const rows = [];
  list.forEach(([kind, text], i) => {
    const type = TYPE[kind], dent = kind === 'li' ? 42 : 0;
    if (i) y += type[3];
    wrap(text, type, room - dent).forEach((line, n) => { rows.push({ kind, type, line, dent, first: !n, y }); y += type[1]; });
  });
  const H = Math.max(Math.round(y + pad), Math.round(fixed * PX));
  const paint = () => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H;
    if (look === 'paper') {
      const k = g.createLinearGradient(0, 0, W, 0);
      k.addColorStop(0, '#d2ccbd'); k.addColorStop(36 / W, '#f6f2e9'); k.addColorStop(1, '#f1ede3');      // niet helemaal wit: dat is fel in een bril
      g.fillStyle = k; g.fillRect(0, 0, W, H);
    } else if (look === 'field') { g.globalAlpha = 0.86; g.fillStyle = accent; g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, W, H); }
    g.textBaseline = 'middle'; g.textAlign = align;
    const x = align === 'center' ? W / 2 : pad;
    if (look === 'plain') { g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 16; }
    for (const r of rows) {
      font(g, r.type);
      g.fillStyle = look === 'paper' ? (r.kind[0] === 'h' ? accent : r.kind === 'note' ? '#4b4f5a' : color) : ['state', 'link'].includes(r.kind) ? mark : color;
      if (r.kind === 'link' && look === 'paper') g.fillStyle = accent;
      if (r.dent && r.first) { g.beginPath(); g.arc(pad + 9, r.y + r.type[1] / 2, 7, 0, TAU); g.fillStyle = accent; g.fill(); g.fillStyle = color; }
      g.fillText(r.line, x + r.dent, r.y + r.type[1] / 2 + 3);
    }
    return c;
  };
  return { w: W / PX, h: H / PX, paint, round: look === 'plain' ? 0 : 0.018 };
}

// Een knop: een ronde balk met één regel. main = de belangrijkste.
export function knob(text, { main = false, high = 0.105, size = 42 } = {}) {
  const type = [size, 0, main ? 500 : 400];
  font(pen, type);
  const h = Math.round(high * PX), w = Math.max(h, Math.round(pen.measureText(text).width + h * 0.95));
  return { w: w / PX, h: high, round: high / 2, paint() {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = w; c.height = h;
    g.fillStyle = main ? '#fff4e6' : '#1a130d'; g.fillRect(0, 0, w, h);
    g.fillStyle = main ? '#1a0f06' : '#fff4e6'; font(g, type);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3);
    return c;
  } };
}
// Het teken op een stilstaande video.
export const playMark = () => ({ w: 0.2, h: 0.2, round: 0.1, paint() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 200;
  g.fillStyle = 'rgba(10,8,6,.82)'; g.fillRect(0, 0, 200, 200);
  g.fillStyle = '#fff4e6'; g.beginPath(); g.moveTo(78, 56); g.lineTo(150, 100); g.lineTo(78, 144); g.fill();
  return c;
} });

// ------------------------------------------------------------------ de bladzijden van een project
// Elk stuk krijgt een plek op een boog om je heen: turn = hoek naar rechts (radialen), far = afstand, up = hoogte (meters).
export function stations(doc) {
  const get = (k) => doc.body.style.getPropertyValue(k).trim(), accent = get('--field'), on = get('--on'), mark = get('--mark');
  const paper = (nodes, o) => ({ ...card(blocks(nodes), { accent, ...o }), kind: 'card' });
  const pictures = (s, high) => [...s.querySelectorAll('img')].map((img) => {
    const wide = +img.getAttribute('width'), tall = +img.getAttribute('height'), h = wide > tall ? 1.32 * tall / wide : high;
    return { kind: 'image', src: img.getAttribute('src'), w: h * wide / tall, h, round: wide > tall ? 0.02 : 0.045 };
  });
  // Zet stukken naast elkaar, samen midden voor je. Verder opzij hangen ze op dezelfde afstand, naar je toe gedraaid.
  const arc = (items, { far = 1.9, space = 0.09, up = 0 } = {}) => {
    const sizes = items.map((i) => 2 * Math.atan(i.w / 2 / far)), total = sizes.reduce((a, b) => a + b, 0) + space * (items.length - 1);
    let a = -total / 2;
    return items.map((i, n) => { const turn = a + sizes[n] / 2; a += sizes[n] + space; return { far, up, turn, ...i }; });
  };
  const list = [];
  for (const s of doc.querySelector('main').children) {
    const is = (c) => s.classList.contains(c);
    if (is('hero')) list.push(arc([{ ...card(blocks(s.querySelector('.say').children), { look: 'field', width: 0.98, color: on, accent, mark }), kind: 'card' }, ...pictures(s, 1.12)], { space: 0.07 }));
    else if (is('row')) {
      const text = paper(s.querySelector('.txt').childNodes), shots = pictures(s, 1.2);
      list.push(arc(is('flip') ? [text, ...shots] : [...shots, text]));
    } else if (is('film')) {
      const v = s.querySelector('video'), box = s.querySelector('.in'), note = box.querySelector('.note'), title = card([['h2', clean(box.querySelector('h2').textContent)]], { look: 'plain', color: '#fff', align: 'center', width: 1.3 });
      list.push([{ kind: 'card', ...title, turn: 0, far: 2.1, up: 0.62 }, { kind: 'video', src: v.getAttribute('src'), poster: v.getAttribute('poster'), w: 1.85, h: 1.85 * 9 / 16, round: 0.02, turn: 0, far: 2.1, up: 0 },
        ...(note ? [{ kind: 'card', ...card([['p', clean(note.textContent)]], { look: 'plain', color: '#fff', align: 'center', width: 1.7 }), turn: 0, far: 2.1, up: -0.62 }] : [])]);
    } else if (is('try') && s.querySelector('#pi')) list.push([{ kind: 'pi', title: clean(s.querySelector('h2').textContent), text: clean(s.querySelector('label').textContent), accent, w: 1.0, h: 1.1, round: 0.02, turn: 0, far: 1.6, up: 0 }]);
    else if (is('know')) {
      const parts = [...s.querySelectorAll('.in > div')].map((d) => d.childNodes), high = Math.max(...parts.map((p) => paper(p, { width: 0.74 }).h));
      list.push(arc(parts.map((p) => paper(p, { width: 0.74, fixed: high })), { far: 1.85, space: 0.06 }));
    }
  }
  return list;
}

export function letter(doc) {
  const text = [...doc.querySelectorAll('.say p')].map((p) => ['p', clean(p.textContent)]);
  return card([['h2', clean(doc.querySelector('h1').textContent)], ...text, ['link', 'info@jordimeije.com'], ['note', 'Send me an email, or take off your headset: the form is in the normal version of this site.']], { accent: '#7a3300', width: 0.9 });
}

// ------------------------------------------------------------------ het spelletje met pi
// De regels staan in pi.js, dat met gewone invoervelden werkt. Die maken we hier los van de pagina; de toetsen tekenen we zelf.
export async function piGame(item, sound) {
  const { playPi } = await import('./pi.js');
  const box = document.createElement('div');
  box.innerHTML = '<form id="try"><p id="digits">3.</p><input id="pi"><output id="score"></output></form>';
  playPi(box, sound);
  const [input, digits, score] = ['#pi', '#digits', '#score'].map((s) => box.querySelector(s));
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = Math.round(item.w * PX); c.height = Math.round(item.h * PX);
  const W = c.width, keys = [...'1234567890'].map((d, i) => ({ d, x: 70 + (i % 5) * 176, y: 790 + (i > 4) * 140, w: 156, h: 122 }));
  return {
    canvas: c,
    keyAt: (x, y) => keys.findIndex((k) => x * W >= k.x && x * W <= k.x + k.w && y * c.height >= k.y && y * c.height <= k.y + k.h),
    press(i) { input.value += keys[i].d; input.dispatchEvent(new Event('input')); },
    paint(over) {
      g.fillStyle = '#f3efe6'; g.fillRect(0, 0, W, c.height);
      g.textBaseline = 'middle'; g.textAlign = 'left';
      let y = 100;
      const say = (kind, text, color, gap) => { const t = TYPE[kind]; wrap(text, t, W - 140).forEach((l) => { font(g, t); g.fillStyle = color; g.fillText(l, 70, y); y += t[1]; }); y += gap; };
      say('h2', item.title, item.accent, 12);
      say('p', item.text, '#14161c', 40);
      // de laatste cijfers blijven in beeld; een fout is rood
      const wrong = digits.querySelector('i')?.textContent || '', good = digits.textContent.slice(0, digits.textContent.length - wrong.length);
      g.font = `500 84px ${FONT}`; g.fillStyle = '#14161c';
      const line = good.length > 15 ? `…${good.slice(-14)}` : good;
      g.fillText(line, 70, 470);
      if (wrong) { g.fillStyle = '#d9203a'; g.fillText(wrong, 70 + g.measureText(line).width + 6, 470); }
      y = 590;
      say('small', score.textContent, '#14161c', 0);
      keys.forEach((k, i) => {
        g.fillStyle = i === over ? '#ffc93c' : item.accent;
        g.beginPath(); g.roundRect(k.x, k.y, k.w, k.h, 26); g.fill();
        g.fillStyle = i === over ? '#14161c' : '#fff'; g.font = `500 64px ${FONT}`; g.textAlign = 'center';
        g.fillText(k.d, k.x + k.w / 2, k.y + k.h / 2 + 4);
      });
      return c;
    },
  };
}
