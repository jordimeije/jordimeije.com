// De boeken in de kast: elk project krijgt een omslag en een rug in zijn eigen vormen en kleuren.
const S = 1024;
const C = S / 2;
const TAU = Math.PI * 2;

const PI =
  '14159265358979323846264338327950288419716939937510582097494459230781640628620899862803482534211706798214808651328230664709384460955058223172535940812848111745028410270193852110555964462294895493038196';

function random(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function piTrainer(g) {
  const dots = ['#ffc93c', '#ff9f55', '#ff7a85', '#ff85cf', '#b79bff', '#82adff', '#4fc9ea', '#4dd6a2', '#a4d957', '#ffffff'];
  dots.forEach((k, i) => {
    const a = -Math.PI / 2 + (i / dots.length) * TAU;
    g.fillStyle = k;
    g.beginPath();
    g.arc(C + Math.cos(a) * 335, C + Math.sin(a) * 335, 26 + (i % 3) * 7, 0, TAU);
    g.fill();
  });
  // het pi-teken met de hand, zodat het niet van een lettertype afhangt
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 58;
  g.beginPath();
  g.moveTo(330, 440);
  g.quadraticCurveTo(366, 372, 430, 372);
  g.lineTo(700, 372);
  g.stroke();
  g.beginPath();
  g.moveTo(452, 384);
  g.quadraticCurveTo(448, 560, 378, 664);
  g.stroke();
  g.beginPath();
  g.moveTo(596, 384);
  g.quadraticCurveTo(580, 560, 594, 616);
  g.quadraticCurveTo(616, 690, 690, 628);
  g.stroke();
}

function scrollPatrol(g) {
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(C, C, 372, 0, TAU); g.fill();
  g.fillStyle = '#cfdff6';
  g.beginPath(); g.arc(C, C, 282, 0, TAU); g.fill();
  g.fillStyle = '#ffc425';
  g.beginPath(); g.moveTo(C, C); g.arc(C, C, 282, -Math.PI / 2, Math.PI / 6); g.closePath(); g.fill();
  g.strokeStyle = g.fillStyle = '#0b1b36';
  g.lineWidth = 17;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.beginPath();
    g.moveTo(C + Math.cos(a) * 306, C + Math.sin(a) * 306);
    g.lineTo(C + Math.cos(a) * 348, C + Math.sin(a) * 348);
    g.stroke();
  }
  g.beginPath(); g.arc(C, C, 60, 0, TAU); g.fill();
}

function supermarktScan(g) {
  g.fillStyle = '#10100c';
  const bars = [2, 1, 1, 3, 1, 2, 2, 1, 4, 1, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 1, 4, 1, 2, 1, 1, 3, 1, 2];
  let x = 262;
  bars.forEach((b, i) => {
    const w = b * 9.6;
    if (i % 2 === 0) g.fillRect(x, 340, w, i % 8 === 0 ? 372 : 330);
    x += w;
  });
  g.lineWidth = 34;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#0b6b42';
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.beginPath();
    g.moveTo(C + sx * 200, C + sy * 292);
    g.lineTo(C + sx * 262, C + sy * 292);
    g.quadraticCurveTo(C + sx * 330, C + sy * 292, C + sx * 330, C + sy * 224);
    g.lineTo(C + sx * 330, C + sy * 162);
    g.stroke();
  }
}

function puzzelSamen(g) {
  const col = { nw: '#2a90ec', ne: '#86c41f', sw: '#f7971d', se: '#a34fd1' };
  g.fillStyle = col.nw; g.fillRect(0, 0, C, C);
  g.fillStyle = col.ne; g.fillRect(C, 0, C, C);
  g.fillStyle = col.sw; g.fillRect(0, C, C, C);
  g.fillStyle = col.se; g.fillRect(C, C, C, C);
  const knob = (x, y, k) => { g.fillStyle = k; g.beginPath(); g.arc(x, y, 62, 0, TAU); g.fill(); };
  const seam = (draw) => { g.strokeStyle = 'rgba(8,22,46,.78)'; g.lineWidth = 15; g.beginPath(); draw(); g.stroke(); };
  knob(C + 40, 300, col.nw);
  knob(C - 40, 724, col.se);
  knob(300, C + 40, col.nw);
  knob(724, C + 40, col.ne);
  const t = Math.acos(40 / 62);
  seam(() => { g.moveTo(C, 0); g.lineTo(C, 300 - 47); g.arc(C + 40, 300, 62, Math.PI + t, Math.PI - t + TAU); g.lineTo(C, 724 - 47); g.arc(C - 40, 724, 62, -t, t, true); g.lineTo(C, S); });
  seam(() => { g.moveTo(0, C); g.lineTo(300 - 47, C); g.arc(300, C + 40, 62, -Math.PI / 2 - t, -Math.PI / 2 + t, true); g.lineTo(724 - 47, C); g.arc(724, C + 40, 62, -Math.PI / 2 - t, -Math.PI / 2 + t, true); g.lineTo(S, C); });
  const face = (x, y) => {
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x - 48, y, 19, 0, TAU); g.arc(x + 48, y, 19, 0, TAU); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 15; g.lineCap = 'round';
    g.beginPath(); g.arc(x, y + 22, 52, 0.45, Math.PI - 0.45); g.stroke();
  };
  face(318, 330);
  face(706, 716);
}

// Een canvas met een geselecteerd frame, en lijnen naar een ruit en een rondje.
function in2canvas(g) {
  const dark = '#17122b', purple = '#8000ff';
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = 'rgba(23,18,43,.20)';
  for (let y = 120; y < 960; y += 74) for (let x = 66; x < 1000; x += 74) { g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); }
  g.strokeStyle = dark; g.lineWidth = 15;
  g.beginPath(); g.moveTo(560, 540); g.bezierCurveTo(560, 720, 330, 640, 330, 740); g.stroke();
  g.beginPath(); g.moveTo(560, 540); g.bezierCurveTo(560, 700, 760, 640, 760, 730); g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(330, 716); g.lineTo(440, 808); g.lineTo(330, 900); g.lineTo(220, 808); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.arc(760, 808, 84, 0, TAU); g.fill(); g.stroke();
  g.fillRect(220, 170, 600, 400);
  g.save();
  g.beginPath(); g.rect(220, 170, 600, 400); g.clip();
  g.fillStyle = '#e9dcff'; g.fillRect(220, 170, 600, 400);
  g.fillStyle = '#ff9d2e'; g.beginPath(); g.arc(680, 290, 52, 0, TAU); g.fill();
  g.fillStyle = '#b77bff'; g.beginPath(); g.moveTo(200, 590); g.lineTo(400, 320); g.lineTo(600, 590); g.fill();
  g.fillStyle = purple; g.beginPath(); g.moveTo(430, 590); g.lineTo(610, 400); g.lineTo(830, 590); g.fill();
  g.restore();
  g.strokeStyle = purple; g.lineWidth = 14; g.strokeRect(220, 170, 600, 400);
  for (const [x, y] of [[220, 170], [820, 170], [220, 570], [820, 570]]) { g.fillStyle = '#fff'; g.fillRect(x - 25, y - 25, 50, 50); g.strokeRect(x - 25, y - 25, 50, 50); }
  g.fillStyle = dark; g.strokeStyle = '#ffffff'; g.lineWidth = 12;
  g.beginPath(); g.moveTo(806, 556); g.lineTo(850, 712); g.lineTo(884, 646); g.lineTo(954, 622); g.closePath(); g.stroke(); g.fill();
}

// Een werkweek met geschreven uren, en de klok die nog loopt.
function flowkip(g) {
  const week = [[['#ffffff', 190], ['#8fe3dc', 250]], [['#8fe3dc', 330], ['#ffb84d', 120]], [['#ffffff', 270], ['#c79bff', 180]], [['#ffb84d', 150], ['#8fe3dc', 130]], []];
  week.forEach((day, i) => {
    const x = 122 + i * 160;
    g.fillStyle = 'rgba(255,255,255,.10)';
    g.beginPath(); g.roundRect(x, 340, 140, 500, 26); g.fill();
    let y = 840;
    for (const [k, h] of day) { y -= h; g.fillStyle = k; g.beginPath(); g.roundRect(x, y + 5, 140, h - 10, 22); g.fill(); }
  });
  g.fillStyle = '#fff'; g.beginPath(); g.arc(726, 292, 168, 0, TAU); g.fill();
  g.strokeStyle = '#ffb84d'; g.lineWidth = 34; g.lineCap = 'round';
  g.beginPath(); g.arc(726, 292, 122, -Math.PI / 2, Math.PI * 0.72); g.stroke();
  g.fillStyle = '#063f45';
  g.beginPath(); g.roundRect(678, 234, 34, 116, 12); g.roundRect(740, 234, 34, 116, 12); g.fill();
}

// Links de bron, rechts het opgemaakte blad.
function in2docs(g) {
  g.save();
  g.translate(392, 490); g.rotate(-0.10);
  g.fillStyle = '#25103f'; g.beginPath(); g.roundRect(-240, -330, 480, 660, 30); g.fill();
  const code = [[0, 120, '#ffb84d'], [0, 250, '#c79bff'], [40, 190, '#7ee0c6'], [40, 230, '#ffffff'], [40, 140, '#7ee0c6'], [0, 60, '#c79bff'], [0, 210, '#ffb84d'], [40, 170, '#ffffff'], [40, 220, '#7ee0c6'], [0, 60, '#c79bff']];
  code.forEach(([x, w, k], i) => { g.fillStyle = k; g.beginPath(); g.roundRect(-196 + x, -270 + i * 56, w, 22, 11); g.fill(); });
  g.restore();
  g.save();
  g.translate(664, 540); g.rotate(0.07);
  g.shadowColor = 'rgba(20,0,50,.45)'; g.shadowBlur = 50; g.shadowOffsetY = 18;
  g.fillStyle = '#ffffff'; g.fillRect(-235, -332, 470, 664);
  g.shadowColor = 'transparent';
  g.fillStyle = '#8a05ff'; g.beginPath(); g.roundRect(-180, -276, 90, 90, 18); g.fill();
  g.fillStyle = '#1b1426'; g.beginPath(); g.roundRect(-180, -146, 290, 40, 10); g.fill();
  g.fillStyle = '#c9c2d4';
  [350, 330, 360, 240].forEach((w, i) => { g.beginPath(); g.roundRect(-180, -72 + i * 40, w, 18, 9); g.fill(); });
  g.fillStyle = '#f1e6ff'; g.beginPath(); g.roundRect(-180, 110, 360, 160, 16); g.fill();
  g.fillStyle = '#8a05ff';
  [[-156, 134, 150], [-156, 180, 190], [-156, 226, 110], [92, 134, 64], [92, 180, 64], [92, 226, 64]].forEach(([x, y, w]) => { g.beginPath(); g.roundRect(x, y, w, 20, 10); g.fill(); });
  g.restore();
}

// Afleveringen op een rij, met de volgende in beeld.
function pokeApp(g) {
  const dark = '#14151e';
  [['#ffb199', 180, 470], ['#7c2f3d', 290, 600]].forEach(([k, y, w], i) => { g.fillStyle = k; g.beginPath(); g.roundRect(C - w / 2, y - i * 24, w, 300, 44); g.fill(); });
  g.fillStyle = dark; g.beginPath(); g.roundRect(142, 344, 740, 440, 56); g.fill();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff'; g.lineWidth = 44; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(452, 446); g.lineTo(610, 540); g.lineTo(452, 634); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.24)'; g.beginPath(); g.roundRect(204, 710, 616, 22, 11); g.fill();
  g.fillStyle = '#ff684c'; g.beginPath(); g.roundRect(204, 710, 390, 22, 11); g.fill();
  g.beginPath(); g.arc(594, 721, 26, 0, TAU); g.fill();
  [0, 1, 2, 3, 4].forEach((i) => { g.fillStyle = i < 2 ? dark : 'rgba(20,21,30,.30)'; g.beginPath(); g.arc(C - 144 + i * 72, 856, 20, 0, TAU); g.fill(); });
}

// Een cassette: links staat het beeld nog vol strepen en ruis, rechts is het weer rustig.
function vhs(g) {
  const dark = '#241c1e', stripes = ['#e4572e', '#f3a712', '#2a9d8f', '#2f6690', '#7b2d5b'];
  stripes.forEach((k, i) => {
    g.fillStyle = k;
    g.fillRect(C, 176 + i * 34, C, 34);                            // rechts: strakke banen
    for (let x = 0, n = 0; x < C; x += 32, n++) {                  // links: dezelfde banen, verschoven en met gaten
      const r = Math.abs(Math.sin(n * 12.9 + i * 78.2) * 43758.5) % 1;
      if (r > 0.10) g.fillRect(x, 176 + i * 34 + (r - 0.5) * 26 * (1 - x / 620), 32, 34 * (0.55 + 0.45 * r));
    }
  });
  g.save();
  g.translate(C, 630); g.rotate(-0.05); g.scale(0.88, 0.88);
  g.shadowColor = 'rgba(40,20,10,.35)'; g.shadowBlur = 46; g.shadowOffsetY = 20;
  g.fillStyle = dark; g.beginPath(); g.roundRect(-410, -230, 820, 460, 34); g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(-340, -186, 680, 112, 14); g.fill();
  g.fillStyle = '#e4572e'; g.fillRect(-340, -100, 680, 14);
  g.fillStyle = '#c9b9a4'; g.beginPath(); g.roundRect(-300, -156, 380, 20, 10); g.fill();
  g.fillStyle = '#0f0b0c'; g.beginPath(); g.roundRect(-340, -40, 680, 214, 22); g.fill();
  for (const [x, tape] of [[-196, 98], [196, 62]]) {
    g.fillStyle = '#6b3a24'; g.beginPath(); g.arc(x, 67, tape, 0, TAU); g.fill();
    g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(x, 67, 46, 0, TAU); g.fill();
    g.fillStyle = '#0f0b0c'; g.beginPath(); g.arc(x, 67, 25, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; g.fillRect(x + Math.cos(a) * 34 - 7, 67 + Math.sin(a) * 34 - 7, 14, 14); }
  }
  g.fillStyle = '#ffffff';                                         // een driehoek: afspelen maar
  g.beginPath(); g.moveTo(-26, 28); g.lineTo(42, 67); g.lineTo(-26, 106); g.closePath(); g.fill();
  g.restore();
}

// De weekring uit de app: zeven dagen om een zon, en het licht staat op zondag.
function happyDoomsday(g) {
  const sun = '#ffa63d', ray = (i, from, to, w, k) => { g.save(); g.translate(C, C); g.rotate(i * TAU / 7); g.fillStyle = k; g.beginPath(); g.roundRect(-w / 2, -to, w, to - from, w * 0.28); g.fill(); g.restore(); };
  g.save(); g.translate(C, C - 34); g.scale(0.8, 0.8); g.translate(-C, -C);          // zo valt de ring binnen het blad en blijft er plaats voor de naam
  for (let i = 0; i < 7; i++) ray(i, 84, 158, 44, '#a77cc0');
  ray(0, 84, 176, 50, sun);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(C, C, 50, 0, TAU); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 84px ${FONT}`;
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d, i) => {
    const x = C + Math.sin(i * TAU / 7) * 372, y = C - Math.cos(i * TAU / 7) * 372;
    g.fillStyle = i ? '#35124a' : sun; g.beginPath(); g.roundRect(x - 118, y - 74, 236, 148, 42); g.fill();
    g.fillStyle = i ? '#fff' : '#24132f'; g.fillText(d, x, y + 5);
  });
  g.restore();
}

const books = [
  { name: ['Pi', 'Trainer'], paint: piTrainer, bg: '#1c43c4', ink: '#ffffff', mark: '#ffc93c' },
  { name: ['Scroll', 'Patrol'], paint: scrollPatrol, bg: '#0a4fb3', ink: '#ffffff', mark: '#ffc425' },
  { name: ['Supermarkt', 'Scan'], paint: supermarktScan, bg: '#ffd60a', ink: '#10100c', mark: '#0b6b42' },
  { name: ['Puzzel', 'Samen'], paint: puzzelSamen, bg: '#12355c', ink: '#ffffff', mark: '#f7971d' },
  { name: ['in2canvas'], paint: in2canvas, bg: '#c8f135', ink: '#17122b', mark: '#8000ff' },
  { name: ['flowkip'], paint: flowkip, bg: '#00606c', ink: '#ffffff', mark: '#ffb84d' },
  { name: ['in2docs'], paint: in2docs, bg: '#8a05ff', ink: '#ffffff', mark: '#e3c8ff' },
  { name: ['poke-app'], paint: pokeApp, bg: '#ff684c', ink: '#14151e', mark: '#14151e' },
  { name: ['VHS', 'Restauratie'], paint: vhs, bg: '#f4e3c3', ink: '#241c1e', mark: '#d2451e' },
  { name: ['Happy', 'Doomsday'], paint: happyDoomsday, bg: '#5b2377', ink: '#ffffff', mark: '#ffa63d' },
];
export const BOOKS = books.length;
export const SPINES = 4;             // zoveel ruggen naast elkaar op één laag; meer wordt onscherp

const W = 768, H = 1152;
const SHARP = matchMedia('(pointer: coarse)').matches ? 1 : 4 / 3;   // getekend op 1024 × 1536, op een telefoon 768 × 1152: dat scheelt geheugen
function sheet(paint) {
  const c = document.createElement('canvas');
  c.width = W * SHARP;
  c.height = H * SHARP;
  const g = c.getContext('2d');
  g.scale(SHARP, SHARP);
  paint(g);
  return c;
}

const FONT = 'Lexend, system-ui, sans-serif';

const cover = (b, i) => sheet((g) => {
  g.fillStyle = b.bg;
  g.fillRect(0, 0, W, H);
  if (i === 0) { // de decimalen lopen over de hele omslag
    g.fillStyle = 'rgba(255,255,255,.13)';
    g.font = `500 62px ${FONT}`;
    for (let r = 0; r < 17; r++) for (let k = 0; k < 12; k++) g.fillText(PI[(r * 12 + k) % PI.length], 26 + k * 62, 66 + r * 69);
  }
  g.save();
  if (i === 3) { g.beginPath(); g.roundRect(64, 64, W - 128, W - 128, 90); g.clip(); g.translate(64, 64); g.scale((W - 128) / S, (W - 128) / S); }
  else { g.translate((W - S * 0.92) / 2, 8); g.scale(0.92, 0.92); }
  b.paint(g);
  g.restore();
  g.fillStyle = b.ink;
  const size = Math.max(...b.name.map((n) => n.length)) > 8 ? 106 : 128;
  g.font = `600 ${size}px ${FONT}`;
  const long = Math.max(...b.name.map((n) => g.measureText(n).width)), room = W - 2 * 62;
  if (long > room) g.font = `600 ${Math.floor(size * room / long)}px ${FONT}`;     // een lange naam blijft binnen het blad
  b.name.forEach((n, k) => g.fillText(n, 62, H - 70 - (b.name.length - 1 - k) * 122));
});

const spines = (part) => sheet((g) => {
  const w = W / SPINES;
  part.forEach((b, i) => {
    g.fillStyle = b.bg;
    g.fillRect(i * w, 0, w + 1, H);
    g.fillStyle = b.mark;
    g.fillRect(i * w, 70, w + 1, 34);
    g.fillRect(i * w, H - 104, w + 1, 34);
    g.save();
    g.translate((i + 0.5) * w, H / 2);
    g.rotate(Math.PI / 2);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = b.ink;
    g.font = `600 98px ${FONT}`;
    g.fillText(b.name.join(' '), 0, 6, H - 270);
    g.restore();
  });
});

export const covers = () => [...books.map(cover), ...Array.from({ length: Math.ceil(BOOKS / SPINES) }, (_, i) => spines(books.slice(i * SPINES, (i + 1) * SPINES)))];

// Alle cijfers en letters in vakjes van 128 × 128, voor de werelden in de boeken.
export function glyphs() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 1024;
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 100px ${FONT}`;
  [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'].forEach((s, i) => g.fillText(s, (i % 8) * 128 + 64, (i >> 3) * 128 + 70));
  return c;
}

// Het materiaal van de boeken en de kast: drie naadloze lagen (0 = leer, 1 = linnen, 2 = hout). De videokaart tekent ze één keer.
// Elke laag begint als hoogtekaart. Daaruit komt: rg = de normaal (scheef opzij, scheef omhoog), b = de hoogte, a = hoe open het ligt (donker in groeven).
export const MATERIAL = { size: 1024, layers: 3, shader: `#version 300 es
precision highp float;
precision highp int;
out vec4 outColor;
uniform float uSize;
uniform int uLayer;
uniform int uPass;             // eerst 0: de hoogtekaart, dan 1: de normaal die daarbij hoort
uniform sampler2D uHeight;

float hash(ivec2 p, int s) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(s) * 2147483647u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 65535u) / 65535.0;
}
ivec2 loop(ivec2 p, ivec2 n) { return ((p % n) + n) % n; }
float noise(vec2 uv, ivec2 n, int s) {           // zachte ruis die na n vakjes herhaalt
  vec2 p = uv * vec2(n), f = fract(p);
  ivec2 i = ivec2(floor(p));
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(loop(i, n), s), hash(loop(i + ivec2(1, 0), n), s), f.x), mix(hash(loop(i + ivec2(0, 1), n), s), hash(loop(i + 1, n), s), f.x), f.y);
}
// Cellen: x = hoe ver van de rand tussen twee cellen, y = eigen getal van de cel.
vec2 cells(vec2 uv, int n, int s) {
  vec2 p = uv * float(n), f = fract(p);
  ivec2 i = ivec2(floor(p));
  float a = 9.0, b = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = loop(i + ivec2(x, y), ivec2(n));
    float d = length(vec2(x, y) + 0.12 + 0.76 * vec2(hash(c, s), hash(c, s + 1)) - f);
    if (d < a) { b = a; a = d; id = hash(c, s + 2); } else b = min(b, d);
  }
  return vec2(b - a, id);
}
float height(vec2 uv) {
  if (uLayer == 0) {                             // leer: bobbeltjes, met plooien en craquelé erdoorheen
    vec2 w = uv + 0.012 * vec2(noise(uv, ivec2(18), 3), noise(uv, ivec2(18), 4));
    vec2 small = cells(w, 58, 10), big = cells(uv + 0.05 * vec2(noise(uv, ivec2(7), 5), noise(uv, ivec2(7), 6)), 9, 20);
    float pebble = smoothstep(0.0, 0.42, small.x) * (0.70 + 0.30 * small.y);
    float crack = smoothstep(0.0, 0.07 + 0.10 * noise(uv, ivec2(13), 7), big.x);
    float worn = smoothstep(0.25, 0.75, noise(uv, ivec2(6), 8));
    return 0.52 * pebble * mix(0.55, 1.0, worn) + 0.30 * crack + 0.10 * noise(uv, ivec2(9), 9) + 0.08 * noise(uv, ivec2(210), 11);
  }
  if (uLayer == 1) {                             // linnen: draden over en onder elkaar, niet allemaal even dik
    const float N = 84.0;
    vec2 p = (uv + 0.0016 * vec2(noise(uv, ivec2(5, 40), 1), noise(uv, ivec2(40, 5), 2))) * N;
    ivec2 i = loop(ivec2(floor(p)), ivec2(N));
    vec2 f = fract(p) * 2.0 - 1.0;
    float side = (i.x + i.y) % 2 == 0 ? 1.0 : -1.0;
    vec2 thick = vec2(0.72 + 0.5 * noise(uv, ivec2(84, 9), 30), 0.72 + 0.5 * noise(uv, ivec2(9, 84), 31));
    vec2 round_ = sqrt(max(1.0 - f * f / (thick * thick), 0.0));
    float up = cos(f.y * 1.5708) * side, over = -cos(f.x * 1.5708) * side;
    float weave = max(round_.x * (0.66 + 0.34 * up), round_.y * (0.66 + 0.34 * over));
    float slub = noise(uv, ivec2(84, 5), 34) + noise(uv, ivec2(5, 84), 35);              // hier en daar een dikkere draad, over een lang stuk
    return 0.40 * weave + 0.30 * slub * (0.5 + 0.5 * weave) + 0.14 * noise(uv, ivec2(11), 32) + 0.05 * noise(uv, ivec2(250), 33);
  }
  // hout: de nerf loopt van links naar rechts
  float bend = noise(uv, ivec2(2, 6), 40) + 0.25 * noise(uv, ivec2(5, 13), 41);
  float rings = 0.5 + 0.5 * sin(6.2831853 * (uv.y * 11.0 + bend * 1.5));
  float fibre = noise(uv, ivec2(5, 170), 42) * 0.6 + noise(uv, ivec2(11, 290), 43) * 0.4;
  float pore = smoothstep(0.70, 0.80, noise(uv, ivec2(26, 330), 44)) * rings;
  return 0.40 * rings * rings + 0.42 * fibre - 0.30 * pore + 0.3;
}
float at(int x, int y) { vec2 c = texelFetch(uHeight, loop(ivec2(gl_FragCoord.xy) + ivec2(x, y), ivec2(uSize)), 0).rg; return c.r + c.g / 255.0; }
void main() {
  if (uPass == 0) {                              // hoogte in twee bytes, anders zie je traptreden
    float h = clamp(height(gl_FragCoord.xy / uSize), 0.0, 0.9999) * 255.0;
    outColor = vec4(floor(h) / 255.0, fract(h), 0.0, 1.0);
    return;
  }
  float h = at(0, 0);
  vec2 slope = vec2(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)) * 0.5;
  slope *= uLayer == 0 ? 9.0 : uLayer == 1 ? 5.5 : 7.0;
  vec3 n = normalize(vec3(-slope, 1.0));
  float open = at(5, 0) + at(-5, 0) + at(0, 5) + at(0, -5) + at(4, 4) + at(-4, 4) + at(4, -4) + at(-4, -4);   // hoger dan de buren = open, lager = in een groef
  outColor = vec4(n.xy * 0.5 + 0.5, h, clamp(0.72 + 2.2 * (h - open / 8.0), 0.0, 1.0));
}` };

// Naadloze ruis, voor het gas in de schijf en het stof tussen de sterren.
export function noise(size = 256) {
  const out = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 4; ch++) {
    const f = new Float32Array(size * size);
    const rnd = random(1009 + ch * 7919);
    let amp = 1;
    for (let cells = 4; cells <= 128; cells *= 2) {
      const grid = Float32Array.from({ length: cells * cells }, rnd);
      const k = cells / size;
      for (let y = 0; y < size; y++) {
        const gy = y * k, y0 = gy | 0, y1 = (y0 + 1) % cells;
        let fy = gy - y0; fy = fy * fy * (3 - 2 * fy);
        for (let x = 0; x < size; x++) {
          const gx = x * k, x0 = gx | 0, x1 = (x0 + 1) % cells;
          let fx = gx - x0; fx = fx * fx * (3 - 2 * fx);
          const a = grid[y0 * cells + x0], b = grid[y0 * cells + x1], c = grid[y1 * cells + x0], d = grid[y1 * cells + x1];
          f[y * size + x] += amp * (a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy);
        }
      }
      amp *= 0.56;
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < f.length; i++) out[i * 4 + ch] = ((f[i] - lo) / (hi - lo)) * 255;
  }
  return { size, data: out };
}
