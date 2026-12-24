// Dezelfde reis in een VR-bril (WebXR). Dit bestand wordt pas geladen als de browser een bril ondersteunt.
// Per oog tekenen we de ruimte met de shaders van de gewone 3D-versie op een klein beeld, dat scherper is in het midden (spread en
// pack in shaders.js). Daaroverheen komen op volle scherpte de kaarten, knoppen en aanwijsstralen.
//
// Twee ruimtes: de kamer van de bril (meters, x rechts, y omhoog, z naar je toe) en de ruimte van de reis. rig zegt hoe ze op elkaar
// liggen. Alleen rig beweegt; je hoofd is altijd van jezelf. Het beeld kantelt nooit en bij snelheid worden de randen donker.
import { HEAD, HOLE, TESSERACT, WORLD, BLEND, DOWN, UP, forVR } from './shaders.js';
import { EYE, WALL, books, gap, slotOf, bookAt, glare } from './journey.js';
import { NEURONS } from './brain-map.js';
import { fetchPage } from './world.js';
import { card, knob, letter, piGame, playMark, stations } from './xr-pages.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const spin = ([x, y, z], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, y, z * c - x * s]; };
const heading = (d) => Math.atan2(d[0], d[2]);     // kompasrichting: 0 = langs +z
function times(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }

// Schaal: zoveel eenheden van de reis passen in één meter. Een plank is dan 37 cm hoog en een projectboek 33 cm.
const S = { hole: 0.15, tess: 2.4, page: 0.6, world: 1.8, brain: 1.1 };
const DOOR = S.world / S.page;                     // zoveel groter is de wereld achter de bladzijde; zo klopt de maat precies als je erdoor gaat
const FAR = 16, OUTSIDE = 25;                      // afstand tot het gat bij het begin, en later bij de brief
const FALL = 4.6, SILENCE = 0.5, DIVE = 3.2;       // korter dan op een scherm
const OPEN = 1.1, SUCK = 1.7, INTO = 2.4, TURN = 1.25, FLIGHT = 3.8;
const STEP = 7, START = 1.6;                       // afstand tussen de bladzijden, net als in world.js
const SIZE = 0.03, BIG = 2.4;                      // het brein: maat van de cellen, en hoeveel groter het achter de kast hangt
const HEART = [gap.side * (WALL + 4.9), gap.row * 0.88 + 0.01, gap.z];
const SEAT = 60 * SIZE * BIG;                      // zo ver van het midden van het brein kom je tot stilstand
const calm = matchMedia('(prefers-reduced-motion: reduce)');      // minder beweging: geen vluchten, alleen even donker en dan ben je er
const cells = NEURONS.flatMap((n) => n.slice(0, 4).map((v) => v * SIZE));

// Van mooi naar snel. scale = beeldpunten per oog ten opzichte van de bril; de regelaar kiest op basis van de gemeten beeldtijd.
const QUALITY = [
  { scale: 0.95, steps: 90, relief: 1, film: 1, glow: 1 }, { scale: 0.78, steps: 80, relief: 1, film: 1, glow: 1 },
  { scale: 0.64, steps: 72, relief: 1, film: 1, glow: 1 }, { scale: 0.52, steps: 64, relief: 1, film: 1, glow: 1 },
  { scale: 0.43, steps: 56, relief: 0, film: 1, glow: 1 }, { scale: 0.36, steps: 48, relief: 0, film: 0, glow: 1 },
  { scale: 0.30, steps: 44, relief: 0, film: 0, glow: 0 }, { scale: 0.24, steps: 40, relief: 0, film: 0, glow: 0 },
];

const OUT = HEAD + `
uniform sampler2D uScene, uGlow;
uniform vec4 uBox;             // het deel van het beeld dat bij dit oog hoort
uniform float uFade, uTunnel, uBloom, uSeed;
void main() {
  vec2 x = (gl_FragCoord.xy - uBox.xy) / uBox.zw * 2.0 - 1.0, uv = pack(x) * 0.5 + 0.5;
  vec3 c = texture(uScene, uv).rgb;
  if (uBloom > 0.0) c += texture(uGlow, uv).rgb * uBloom;
  c *= uFade * 0.92 * mix(1.0, 1.0 - smoothstep(0.38, 0.85, length(x * uEye.xy + uEye.zw)), uTunnel);   // bij snelheid worden de randen donker
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  outColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.008, 1.0);
}`;
const PLATE_VERT = `#version 300 es
uniform mat4 uAt;
uniform vec2 uSize;            // halve breedte en hoogte in meters
out vec2 vUv;
void main() { vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = uAt * vec4((vUv * 2.0 - 1.0) * uSize, 0.0, 1.0); }`;
const PLATE = HEAD + `
in vec2 vUv;
uniform vec2 uSize;
uniform int uMode;             // 0 kaart, 1 stip waar je wijst, 2 straal
uniform sampler2D uPic;
uniform float uSee, uRound, uHot, uFill;
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uSize;
  if (uMode == 0) {
    vec2 q = abs(p) - uSize + uRound;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRound, e = max(fwidth(d), 1e-5);
    vec4 c = texture(uPic, vec2(vUv.x, 1.0 - vUv.y));
    c.rgb = mix(c.rgb, vec3(1.0, 0.76, 0.48), uHot * smoothstep(-0.007 - e, -0.007, d));                // aangewezen: een gouden rand
    outColor = c * uSee * clamp(-d / e, 0.0, 1.0);
  } else if (uMode == 1) {
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q), e = fwidth(r) * 1.2, ring = smoothstep(0.62 - e, 0.62, r) * (1.0 - smoothstep(0.92, 0.92 + e, r));
    float done = step(fract(atan(q.x, q.y) / 6.2831853 + 1.0), uFill), core = 1.0 - smoothstep(0.34, 0.34 + e, r), edge = 1.0 - smoothstep(0.98 - e, 0.98, r);
    outColor = vec4(vec3(1.0, 0.93, 0.82) * max(core, ring * done), max(max(core, ring * done), edge * 0.35)) * uSee;
  } else {
    float a = pow(1.0 - abs(vUv.x * 2.0 - 1.0), 1.5) * mix(0.75, 0.12, vUv.y) * smoothstep(0.0, 0.03, vUv.y) * uSee;
    outColor = vec4(vec3(1.0, 0.86, 0.68) * a, a * 0.6);
  }
}`;

// journey = wat createJourney teruggaf. ended(plek, begonnen) = de bril gaat af.
export async function createVR({ journey, sound, ended }) {
  const { space } = journey, { gl } = space, { program, done, target, tex, shelves, halton, noiseTex, glyphTex } = space.parts;
  await journey.ready;
  await gl.makeXRCompatible();
  const plateVert = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(plateVert, PLATE_VERT);
  gl.compileShader(plateVert);
  const prog = { hole: program(forVR(HOLE)), tess: program(forVR(TESSERACT)), world: program(forVR(WORLD)), blend: program(forVR(BLEND)), out: program(forVR(OUT)), plate: program(PLATE, plateVert), down: program(DOWN), up: program(UP) };
  await done(Object.values(prog));
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  const names = [...books, gap].map((f) => document.querySelector(`#${f.id} h2`).textContent);

  // ================================================================ tekenen
  let eyes = [], level = 0, count = 0;
  const drop = (t) => { if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } };
  const empty = (e) => [e.raw, e.now, e.past, e.door, ...e.glow].forEach(drop);
  function sized(i, w, h) {
    const e = eyes[i];
    if (e && e.w === w && e.h === h) return e;
    if (e) empty(e);
    const t = (k) => target(Math.max(2, w >> k), Math.max(2, h >> k));
    gl.activeTexture(gl.TEXTURE0);
    return (eyes[i] = { w, h, raw: t(0), now: t(0), past: t(0), door: t(1), glow: [t(1), t(2), t(3)], seen: null, scene: '' });
  }
  // Tekent een heel beeld in t. Wat erin stond is niet meer nodig; dat scheelt een bril veel geheugenverkeer.
  function fill(t, keep) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
    gl.viewport(0, 0, t.w, t.h);
    if (!keep) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function camera(o, cam, to, time) {
    gl.useProgram(o.p);
    gl.uniform2f(o.u.uRes, to.w, to.h);
    gl.uniform3fv(o.u.uCam, cam.pos);
    gl.uniformMatrix3fv(o.u.uView, false, [...cam.r, ...cam.u, ...cam.f]);
    gl.uniform4fv(o.u.uEye, cam.lens);
    gl.uniform1f(o.u.uTan, cam.lens[1]);
    gl.uniform1f(o.u.uTime, time);
    gl.uniform1f(o.u.uFade, 1);
    gl.uniform2f(o.u.uJitter, halton(count, 2) - 0.5, halton(count, 3) - 0.5);
  }
  function drawWorld(w, cam, to, time) {
    const o = prog.world;
    camera(o, cam, to, time);
    gl.uniform1i(o.u.uKind, w.world);
    gl.uniform3fv(o.u.uInk, w.ink);
    gl.uniform3fv(o.u.uMark, w.mark);
    gl.uniform1f(o.u.uLoud, w.loud ?? 1);
    tex(0, gl.TEXTURE_2D, glyphTex, o.u.uGlyphs);
    fill(to);
  }
  // De ruimte voor één oog, op het kleine beeld.
  function paint(e, scene, cam, time) {
    const q = QUALITY[level], o = prog[scene.kind];
    if (scene.kind === 'world') drawWorld(scene, cam, e.raw, time);
    else {
      if (scene.leaf) {                            // door de open bladzijde: dezelfde blik, gemeten vanaf het boek
        const k = scene.books[scene.leaf.book], a = [0, 3, 6].map((i) => k.axes.slice(i, i + 3)), into = (p) => a.map((x) => dot(x, p)), p = into(sub(cam.pos, k.pos));
        drawWorld(books[scene.leaf.book], { ...cam, pos: [p[0] * DOOR, p[1] * DOOR, (p[2] - 0.07) * DOOR], r: into(cam.r), u: into(cam.u), f: into(cam.f) }, e.door, time);
      }
      camera(o, cam, e.raw, time);
      gl.uniform1i(o.u.uSteps, scene.kind === 'hole' ? 110 : q.steps);
      tex(0, gl.TEXTURE_2D, noiseTex, o.u.uNoise);
      if (scene.kind === 'hole') { gl.uniform1f(o.u.uDisk, scene.disk); gl.uniform1f(o.u.uStars, 1); }
      else {
        const s = gap.side, d = sub(cam.pos, HEART);
        shelves(o, { ...scene, cells, behind: cam.pos[0] * s > WALL, relief: q.relief, film: q.film ? scene.film : null, world: scene.leaf }, e.door);
        gl.uniform3f(o.u.uBrainEye, d[2] * s / BIG, d[1] / BIG, -d[0] * s / BIG);
        gl.uniformMatrix3fv(o.u.uBrainView, false, [0, 0, -s, 0, 1, 0, s, 0, 0]);
        gl.uniform4f(o.u.uLiveMix, 0, 1, 1, scene.shine);
        gl.uniform1i(o.u.uLive, 2);
      }
      fill(e.raw);
    }
    // uitmiddelen met het vorige beeld van ditzelfde oog
    const was = e.seen, b = prog.blend, same = was && e.scene === scene.name;
    [e.now, e.past] = [e.past, e.now];
    gl.useProgram(b.p);
    gl.uniform1f(b.u.uKeep, same ? scene.keep ?? 0.8 : 0);
    gl.uniform4fv(b.u.uEye, cam.lens);
    const p = same ? was : cam, move = sub(cam.pos, p.pos);
    gl.uniformMatrix3fv(b.u.uTurn, false, [cam.r, cam.u, cam.f].flatMap((a) => [dot(p.r, a), dot(p.u, a), dot(p.f, a)]));
    gl.uniform3f(b.u.uMove, dot(p.r, move), dot(p.u, move), dot(p.f, move));
    tex(0, gl.TEXTURE_2D, e.raw.t, b.u.uNow);
    tex(1, gl.TEXTURE_2D, e.past.t, b.u.uPast);
    fill(e.now);
    e.seen = cam; e.scene = scene.name;
    if (!q.glow) return;
    gl.useProgram(prog.down.p);
    [e.now, ...e.glow].slice(0, 3).forEach((from, i) => {
      const to = e.glow[i];
      gl.uniform2f(prog.down.u.uPx, 1 / to.w, 1 / to.h);
      gl.uniform1f(prog.down.u.uFirst, i ? 0 : 1);
      tex(0, gl.TEXTURE_2D, from.t, prog.down.u.uTex);
      fill(to);
    });
    gl.useProgram(prog.up.p);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const mid = e.glow[1];
    gl.uniform2f(prog.up.u.uPx, 1 / mid.w, 1 / mid.h);
    gl.uniform1f(prog.up.u.uGain, 1);
    tex(0, gl.TEXTURE_2D, e.glow[2].t, prog.up.u.uTex);
    fill(mid, true);
    gl.disable(gl.BLEND);
  }
  // Van het kleine beeld naar de bril; het framebuffer staat al klaar.
  function show(e, cam, box, fade, tunnel) {
    const o = prog.out;
    gl.viewport(box.x, box.y, box.width, box.height);
    gl.useProgram(o.p);
    gl.uniform4f(o.u.uBox, box.x, box.y, box.width, box.height);
    gl.uniform4fv(o.u.uEye, cam.lens);
    gl.uniform1f(o.u.uFade, fade);
    gl.uniform1f(o.u.uTunnel, tunnel);
    gl.uniform1f(o.u.uBloom, QUALITY[level].glow ? 0.6 : 0);
    gl.uniform1f(o.u.uSeed, count);
    tex(0, gl.TEXTURE_2D, e.now.t, o.u.uScene);
    tex(1, gl.TEXTURE_2D, e.glow[1].t, o.u.uGlow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------------------------------------------------------------- kaarten, knoppen en stralen
  // Een kaart heeft een maat (w, h in meters), een plek (pos), een draaiing (yaw, pitch) en een plaatje dat vanzelf wordt klaargemaakt.
  const queue = [];                                // één plaatje per beeld, dan hapert het niet
  const texture = () => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  function upload(item, source, mips = true) {
    if (!item.t) item.t = texture();
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, item.t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) {
      gl.generateMipmap(gl.TEXTURE_2D);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
  }
  function prepare(item) {
    if (item.asked) return;
    item.asked = true;
    if (item.paint && item.kind !== 'pi') queue.push(() => upload(item, item.paint()));
    else if (item.src || item.poster) {
      const from = item.kind === 'video' ? item.poster : item.src;
      item.loading = fetch(from).then((r) => r.blob()).then(createImageBitmap).then((b) => { if (!item.gone) queue.push(() => { upload(item, b); b.close(); }); }).catch((e) => console.warn('Beeld niet geladen:', from, e));
    }
  }
  function discard(item) {
    item.gone = true;
    if (item.mark) discard(item.mark);
    if (item.t) gl.deleteTexture(item.t);
    item.t = null;
    if (item.video) { item.video.pause(); item.video.removeAttribute('src'); item.video.load(); item.video = null; }
  }
  const axesOf = ({ yaw = 0, pitch = 0 }) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return { r: [c, 0, -s], u: [-sp * s, cp, -sp * c], n: [s * cp, sp, c * cp] };
  };
  const model = (r, u, n, p) => new Float32Array([...r, 0, ...u, 0, ...n, 0, ...p, 1]);
  function plate(view, m, w, h, mode, { see = 1, round = 0, hot = 0, fill: part = 1, t = null } = {}) {
    const o = prog.plate;
    gl.uniformMatrix4fv(o.u.uAt, false, times(view, m));
    gl.uniform2f(o.u.uSize, w / 2, h / 2);
    gl.uniform1i(o.u.uMode, mode);
    gl.uniform1f(o.u.uSee, see); gl.uniform1f(o.u.uRound, round); gl.uniform1f(o.u.uHot, hot); gl.uniform1f(o.u.uFill, part);
    if (t) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, t); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ================================================================ de reis
  let session = null, ref = null, layer = null;
  let phase = 'hole', t = 0, clock = 40, begun = false;
  // xr: een plek in de kamer; at: dezelfde plek in de reis; turn: hoe de kamer gedraaid is; s: schaal
  const rig = { xr: [0, 0, 0], at: [0, 0, 0], turn: 0, s: 1 };
  const toTrip = (p) => add(rig.at, spin(sub(p, rig.xr), rig.turn), rig.s);
  const toRoom = (p) => add(rig.xr, spin(sub(p, rig.at), -rig.turn), 1 / rig.s);
  let head = { pos: [0, 0, 0], dir: [0, 0, -1] };  // in de kamer
  const grab = () => { rig.at = toTrip(head.pos); rig.xr = head.pos; };                                // draaipunt naar je hoofd, zonder dat er iets verspringt
  const stand = (at, yaw, s) => { rig.xr = head.pos; rig.at = at; rig.s = s; rig.turn = yaw - heading(head.dir); };   // hier sta je, en recht voor je is yaw
  const facing = () => ({ yaw: heading(head.dir), pitch: Math.asin(clamp(head.dir[1], -1, 1)) });

  let dark = 1, dip = null, tunnel = 0, speed = 0;
  // Even donker worden, dan run, en weer licht.
  function blink(run, seconds = 0.3) { if (!dip) dip = { run, seconds }; }
  function go(name) { phase = name; t = 0; }

  const outs = books.map(() => 0);
  const bookNow = (i) => bookAt(i, outs[i], clock, i === chosen ? smooth(clamp(outs[i] * 1.6 - 0.6)) : 0, shot?.book === i ? shot : undefined);
  let aim = -1, chosen = -1, shot = null, felt = 0, poked = -9, poke = [0, 0], parted = 0, tear = 0, leaf = 0, from = null, shelfTurn = 0;
  let pages = [], at = 0, goal = 0, move = null, ready = false, loud = 1, wanted = '', cracked = false, hinted = false, through = false;
  let klank = null, subjects = [], picked = -1, over = -1, pulse = 0;

  // ---------------------------------------------------------------- losse kaarten en knoppen
  const ui = { base: [0, 0, 0], yaw: 0, list: [], follow: false };
  // Plaats iets om je heen: turn naar rechts, far meter ver, up omhoog ten opzichte van je ogen toen.
  const spot = (item, o) => Object.assign(item, { far: 1.5, turn: 0, up: 0 }, o);
  function setUI(list, follow = false) {
    ui.list.forEach(discard);
    ui.list = list; ui.follow = follow;
    ui.base = head.pos; ui.yaw = heading(head.dir);
  }
  const place = (item) => { const a = ui.yaw - item.turn, d = [Math.sin(a), 0, Math.cos(a)]; item.pos = add(add(ui.base, d, item.far), [0, 1, 0], item.up); item.yaw = a + Math.PI; item.pitch = item.tilt ? Math.atan2(-item.up, item.far) : 0; };
  // Een rij knoppen op heuphoogte.
  function row(buttons, { far = 1.2, up = -0.52 } = {}) {
    const items = buttons.map(([text, run, main]) => Object.assign(knob(text, { main }), { run, label: text })), space = 0.03;
    let x = -(items.reduce((a, b) => a + b.w, 0) + space * (items.length - 1)) / 2;
    return items.map((i) => { const turn = Math.atan((x + i.w / 2) / far); x += i.w + space; return spot(i, { far: Math.hypot(far, x - space - i.w / 2), turn, up, tilt: true }); });
  }
  const menus = {
    hole: () => [spot(card([['h1', 'Jordi van Netten'], ['lead', 'I make Android apps and websites.']], { look: 'plain', color: '#fff4e6', align: 'center', width: 1.3 }), { far: 2.2, up: 1.0 }),
      ...row([['Fall into the black hole', fall, true]], { far: 1.7, up: -0.62 })],
    look: () => [...(hinted ? [] : [spot(card([['small', pointing() ? 'Point at a book and pull the trigger to fall into it. Turn with the thumbstick.' : 'Look at a book for a moment to fall into it.']], { look: 'plain', color: '#fff4e6', align: 'center', width: 0.86 }), { far: 1.4, up: -0.36, hint: true })]),
      ...row([['Contact', () => blink(contact)], ['Leave VR', () => session.end()]])],
    world: () => row([...(goal > 0 ? [['Previous', () => step(-1)]] : []), ['Close the book', closeBook, goal >= pages.length - 1], ...(goal < pages.length - 1 ? [['Next page', () => step(1), true]] : [])], { up: -0.72, far: 1.35 }),
    brain: () => row([['Back through the bookcase', () => blink(leaveBrain), true]], { up: -0.72, far: 1.35 }),
    out: () => row([['Back to the bookcases', () => blink(land), true], ['Fall in again', () => blink(() => { begin(); fall(); })], ['Leave VR', () => session.end()]], { up: -0.68, far: 1.35 }),
  };

  // De namen bij de boeken staan er altijd; ze draaien met je mee.
  const tags = names.map((n) => ({ ...knob(n, { high: 0.07, size: 32 }), tag: true }));

  // ---------------------------------------------------------------- fases
  function begin() {                               // het zwarte gat hangt voor je
    go('hole');
    stand([0, FAR * 0.13, FAR], Math.PI, S.hole);
    setUI(menus.hole());
    sound.play('setMood', 'space');
  }
  function fall() {
    if (phase !== 'hole') return;
    begun = true;
    if (calm.matches) return blink(land);
    grab(); from = rig.at;
    go('fall');
    setUI([]);
    sound.play('fall', FALL, SILENCE, DIVE);
  }
  function dive() { go('dive'); stand([EYE[0], EYE[1], -34], 0, S.tess); }
  function land() {
    if (phase !== 'dive') stand(EYE, 0, S.tess);   // na de vlucht hang je hier al
    go('look');
    chosen = -1; parted = tear = leaf = 0; begun = true;
    setUI(menus.look(), true);
    sound.play('setMood', 'shelves', 3);
  }
  function choose(i) {
    if (phase !== 'look' || dip) return;
    begun = hinted = true;
    setUI([]);
    shelfTurn = rig.turn;
    grab(); from = rig.at;
    if (i === books.length) {
      if (calm.matches) blink(() => { go('in'); t = FLIGHT; }); else go('in');
      through = false;
      sound.play('part'); sound.play('through', FLIGHT); sound.play('setMood', 'brain', 2);
      return;
    }
    chosen = i;
    // het boek komt naar jou toe, recht voor je en iets onder je ogen
    const d = spin([Math.sin(heading(head.dir)), 0, Math.cos(heading(head.dir))], rig.turn), end = add(from, d, 0.60 * S.tess);
    shot = { book: i, pos: from, target: [clamp(end[0], -1.4, 1.4), end[1] - 0.05 * S.tess, end[2]] };
    go('book');
    openPages(books[i].id);
    sound.play('book', i);
  }

  // ---------------------------------------------------------------- in een boek
  async function openPages(id) {
    ready = false; wanted = id;
    pages.flat().forEach(discard);
    pages = [];
    try {
      const list = stations(await fetchPage(id));
      if (wanted !== id || !session) return;
      pages = list;
      for (const item of pages.flat()) if (item.kind === 'pi') { item.game = await piGame(item, (n, good) => sound.play(good ? 'digit' : 'wrong', n)); item.dirty = true; }
      pages[0].forEach(prepare);
      await Promise.all(pages[0].map((i) => i.loading));
      queue.push(() => { if (wanted === id) ready = true; });
    } catch (e) { console.warn(e); if (wanted === id && session) blink(putBack); }
  }
  function enterWorld() {
    const k = bookAt(chosen, 1, clock, 1, shot), a = Math.atan2(k.axes[6], k.axes[8]);
    grab();
    const p = spin(sub(rig.at, k.pos), -a);
    rig.at = [p[0] * DOOR, p[1] * DOOR, Math.min((p[2] - 0.07) * DOOR, 0)];
    rig.turn -= a; rig.s = S.world;
    from = rig.at; at = goal = 0; move = null;
    go('world');
    pages.flat().forEach(prepare);
    sound.play('setMood', books[chosen].id, 2);
  }
  const seat = (i) => [0, 0, -(i + START) * STEP];
  function step(d) {
    const to = clamp(goal + d, 0, pages.length - 1);
    if (phase !== 'world' || t < INTO * 0.8 || dip || to === goal) return;
    pages[goal].forEach((i) => i.video?.pause());
    goal = to;
    if (calm.matches) return blink(() => { grab(); rig.at = seat(goal); at = goal; setUI(menus.world()); sound.play('page', books[chosen].id); });
    grab(); from = rig.at;
    move = { from: at, t: 0 };
    setUI([]);
    sound.play('page', books[chosen].id);
  }
  function closeBook() { if (phase === 'world') { sound.play('inhale', 0.5); blink(putBack, 0.35); } }
  function putBack() {                             // weer tussen de kasten, met alles nog op dezelfde plek om je heen
    pages.flat().forEach(discard); pages = []; wanted = '';
    sound.duck(false);
    go('look');
    rig.xr = head.pos; rig.at = EYE; rig.turn = shelfTurn; rig.s = S.tess;
    leaf = 0; chosen = -1; dark = 1;
    setUI(menus.look(), true);
    sound.play('shut'); sound.play('setMood', 'shelves', 1.5);
  }

  // ---------------------------------------------------------------- het brein
  const cell = (i) => { const n = NEURONS[i], s = gap.side; return add(HEART, [-n[2] * s, n[1], n[0] * s], SIZE * BIG); };
  async function arrive() {
    go('brain');
    setUI(menus.brain());
    picked = 0;
    try {
      if (!subjects.length) {
        const { profiel, categorieen } = await import('/brein-cv/demo/js/data.js'), list = [{ name: profiel.naam, title: profiel.titel, text: profiel.intro, kind: 'hub' }];
        for (const c of categorieen) { list.push({ name: c.naam, text: c.omschrijving, kind: 'cat', c, power: c.intensiteit }); for (const s of c.skills) list.push({ name: s.naam, title: c.naam, text: s.omschrijving, kind: 'skill', c, power: s.intensiteit }); }
        subjects = list.slice(0, NEURONS.length).map((s, i) => ({ ...s, i, no: s.c ? categorieen.indexOf(s.c) : 6, color: NEURONS[i][5], tag: { ...knob(s.name, { high: 0.075, size: s.kind === 'skill' ? 32 : 38, main: s.kind !== 'skill' }), tag: true } }));
      }
      const share = sound.on && sound.share();
      if (share && !klank) klank = (await import('/brein-cv/demo/js/geluid.js')).createKlank(share.ctx, share.out);
      if (phase !== 'brain') return;
      klank?.aanUit(sound.on);
      about(0);
    } catch (e) { console.warn('Geen onderwerpen in het brein:', e); }
  }
  function about(i) {
    const s = subjects[i];
    if (!s) return;
    picked = i;
    // de kaart hangt naast het neuron dat je koos, aan de kant waar plek is
    const d = sub(toRoom(cell(i)), head.pos), a = i ? wrap(ui.yaw - heading(d)) : 0, side = a > 0.2 ? -1 : 1;
    ui.list.filter((x) => x.about).forEach(discard);
    ui.list = ui.list.filter((x) => !x.about);
    ui.list.push(spot(card([['h3', s.name], ...(s.title ? [['small', s.title]] : []), ['p', s.text], ...(s.power ? [['note', `Intensiteit ${s.power} van 10`]] : [])], { width: 0.74, accent: '#1c43c4' }), { far: 1.5, turn: a + side * 0.42, up: -0.05, about: true }));
  }
  function leaveBrain() { klank?.aanUit(false); picked = over = -1; parted = tear = 0; sound.play('through', 1.6); putBack(); }

  // ---------------------------------------------------------------- buiten, met de brief
  async function contact() {
    go('out');
    stand([-OUTSIDE * 0.67, OUTSIDE * 0.26, OUTSIDE * 0.67], Math.atan2(0.67, -0.67), S.hole);
    setUI(menus.out());
    sound.play('setMood', 'out');
    try { const doc = await fetchPage('contact'); if (phase === 'out') ui.list.push(spot(letter(doc), { far: 1.55, turn: -0.42, up: 0.05 })); } catch (e) { console.warn(e); }
  }

  // Eén stap in de tijd. Geeft de ruimte terug die nu getekend moet worden.
  function tick(s) {
    t += s; clock += s;
    const before = rig.at;
    if (dip) { dark = Math.min(1, dark + s / dip.seconds); if (dark >= 1) { const d = dip; dip = null; d.run(); } }
    else dark = Math.max(0, dark - s / 0.45);
    let fade = 1, scene = null, rush = 0;

    if (phase === 'fall') {                        // recht vooruit, vlak over de schijf, steeds sneller; geen spiraal
      const k = clamp(t / FALL), g = k ** 2.6, r = lerp(len(from), 1.12, 1 - (1 - g) ** 1.15);
      rig.at = norm(from).map((v) => v * r);
      fade = clamp((1 - k) / 0.10); rush = clamp(k * 1.6) ** 2;
      if (t > FALL) fade = 0;
      if (t > FALL + SILENCE) dive();
    }
    if (phase === 'dive') {
      const k = clamp(t / DIVE), e = 1 - (1 - k) ** 3;
      rig.at = [EYE[0], EYE[1], lerp(-34, EYE[2], e)];
      fade = clamp(t / 0.35); rush = (1 - k) ** 1.4;
      if (k >= 1) land();
    }
    books.forEach((_, i) => {
      const to = i === chosen && phase === 'book' ? 1 : phase === 'look' && i === aim ? 0.3 : 0;
      outs[i] += (to - outs[i]) * (1 - Math.exp(-s * (to === 1 ? 2.6 : 5)));
    });
    felt += ((phase === 'look' && aim === books.length ? 0.6 : phase === 'in' ? 1 : 0) - felt) * (1 - Math.exp(-s * 5));
    if (phase === 'book') {
      if (outs[chosen] < 0.93) { t = 0; cracked = false; } else if (!cracked) { cracked = true; sound.play('openBook'); sound.play('inhale', SUCK, OPEN * 0.8); }
      if (!ready && t > OPEN * 0.8) t = OPEN * 0.8;                                    // nog even wachten tot de eerste bladzijde er is
      leaf = smooth(clamp(t / OPEN));
      const k = clamp((t - OPEN * 0.8) / SUCK);
      if (k > 0 && calm.matches) blink(() => { enterWorld(); t = INTO; rig.at = seat(0); });
      else if (k > 0) {                            // je vliegt naar de bladzijde en wordt kleiner, dus het boek wordt een deur
        const b = bookAt(chosen, 1, clock, 1, shot), g = k ** 2.2;
        rig.at = mix3(from, add(b.pos, b.axes.slice(6, 9), 0.10), g);
        rig.s = S.tess * (S.page / S.tess) ** smooth(k);
        fade = clamp((1 - k) / 0.07); rush = k * k;
      }
      if (k >= 1 && !calm.matches) enterWorld();
    }
    if (phase === 'world') {
      const k = clamp(t / INTO);
      if (k < 1) { rig.at = mix3(from, seat(0), 1 - (1 - k) ** 3); fade = clamp(t / 0.25); rush = (1 - k) ** 1.5; }
      else if (!ui.list.length && !move) setUI(menus.world());
      if (move) {
        move.t += s / TURN;
        const m = smooth(clamp(move.t));
        rig.at = mix3(from, seat(goal), m); at = lerp(move.from, goal, m);
        rush = Math.sin(Math.PI * clamp(move.t)) * 0.8;
        if (move.t >= 1) { move = null; at = goal; setUI(menus.world()); }
      }
      loud = lerp(loud, move || k < 0.8 ? 1 : 0.4, 1 - Math.exp(-s * 3));
      scene = { kind: 'world', name: 'world', ...books[chosen], loud };
    }
    if (phase === 'in') {                          // eerst recht voor de kast, dan erdoor en het brein in
      const k = clamp(t / FLIGHT), e = smooth(k), wall = gap.side * WALL, end = [HEART[0] - gap.side * SEAT, HEART[1], HEART[2]];
      const line = smooth(clamp(k / 0.42));
      rig.at = [lerp(from[0], end[0], e), lerp(from[1], end[1], line), lerp(from[2], end[2], line)];
      rig.s = S.tess * (S.brain / S.tess) ** smooth(clamp((k - 0.35) / 0.65));
      parted = smooth(clamp(k / 0.40)); tear = 1.5 * smooth(clamp((k - 0.24) / 0.30));
      rush = Math.sin(Math.PI * e) * 0.9;
      // vlak voor je erdoorheen gaat heel even donker: de planken schieten dan te dicht langs je ogen
      fade = 1 - Math.exp(-(((rig.at[0] - wall) * 5) ** 2));
      if (!through && rig.at[0] * gap.side > WALL) {           // wees je opzij? Dan komt het brein in dat donkere moment recht voor je
        through = true;
        const off = wrap(Math.atan2(gap.side, 0) - heading(spin(head.dir, rig.turn)));
        if (Math.abs(off) > 0.5) { grab(); rig.turn += off; }
      }
      if (k >= 1) arrive();
    }
    if (phase === 'brain' && klank && (pulse -= s) < 0) { pulse = 0.4 + Math.random() * 1.4; const c = subjects[1 + Math.floor(Math.random() * (subjects.length - 1))]; if (c) klank.signaal(c.no, c.power, Math.random() * 1.2 - 0.6); }

    if (phase === 'hole' || phase === 'fall' || phase === 'out') scene = { kind: 'hole', name: phase, disk: glare(len(rig.at)) };
    if (!scene) {
      scene = { kind: 'tess', name: 'tess', gap: [...slotOf(gap), parted * 0.56], shine: 1.1 + 0.4 * felt, film: [1, felt, tear, clock - poked], poke,
        books: books.map((_, i) => bookNow(i)), leaf: leaf > 0 ? { book: chosen, leaf: leaf * 2.5 } : null };
      // steek je je hoofd in een kast, dan wordt het donker
      if (phase === 'look') { const p = toTrip(head.pos).map((v, i) => { const q = v + (i ? 0 : 4); return Math.abs(q - 8 * Math.round(q / 8)) - 2.2; }); fade *= clamp(Math.max(...p) / 0.22 + 0.1, 0.05); }
    }
    speed = len(sub(rig.at, before)) / rig.s / Math.max(s, 0.004);
    tunnel += (clamp(rush) - tunnel) * (1 - Math.exp(-s * 8));
    sound.play('motion', phase === 'look' || phase === 'brain' ? 0 : clamp(rush * 0.8));
    return { scene, fade: fade * (1 - smooth(clamp(dark))) };
  }

  // ================================================================ aanwijzen
  let rays = [], pinched = false, dwell = { on: null, t: 0 }, stick = {}, shownItems = [];
  const pointing = () => !!session && [...session.inputSources].some((i) => i.targetRayMode === 'tracked-pointer');
  const rayOf = (pose, src) => { const m = pose.transform.matrix; return { src, o: [m[12], m[13], m[14]], d: norm([-m[8], -m[9], -m[10]]) }; };

  // Waar wijst deze straal naar? Eerst de kaarten, dan de ruimte zelf.
  function find(ray) {
    let best = null;
    for (const item of shownItems) {
      if (!item.pos || item.tag || (item.see ?? 1) < 0.5) continue;
      const { r, u, n } = axesOf(item), near = dot(ray.d, n);
      if (near > -0.02) continue;
      const far = dot(sub(item.pos, ray.o), n) / near, p = sub(add(ray.o, ray.d, far), item.pos), x = dot(p, r) / item.w + 0.5, y = 0.5 - dot(p, u) / item.h;
      if (far > 0.05 && x >= 0 && x <= 1 && y >= 0 && y <= 1 && (!best || far < best.far)) best = { far, item, x, y, run: item.run };
    }
    if (best) return best;
    // Bij het gat mag je overal klikken; kies je met kijken, dan moet je er echt naar kijken.
    if (phase === 'hole') return ray.src || dot(ray.d, norm(sub(toRoom([0, 0, 0]), ray.o))) > 0.98 ? { far: 3, key: 'hole', run: fall } : null;
    const o = toTrip(ray.o), d = spin(ray.d, rig.turn), hit = (i, far, run) => { if (!best || far < best.far) best = { i, key: `${phase}${i}`, far: far / rig.s, run }; };
    if (phase === 'look') {
      const side = Math.sign(d[0]), far = (side * WALL - o[0]) / d[0], p = add(o, d, far);
      books.forEach((f, i) => {
        const s = slotOf(f), b = sub(bookNow(i).pos, o), along = dot(b, d);
        const wall = f.side === side && far > 0 && Math.abs(p[2] - s[2]) < 0.24 && Math.abs(p[1] - s[1]) < 0.46;
        if (wall || (along > 0 && len(sub(b, d.map((v) => v * along))) < 0.34)) hit(i, along, () => choose(i));
      });
      if (!best && far > 0 && side === gap.side && Math.abs(p[2] - gap.z) < 1.35 && Math.abs(p[1]) < 1.35) { hit(books.length, far, () => choose(books.length)); best.poke = [p[2] - gap.z, p[1]]; }
    } else if (phase === 'brain') {
      let close = 1;
      subjects.forEach((s) => {
        const a = sub(cell(s.i), o), l = len(a), off = Math.acos(clamp(dot(a, d) / l, -1, 1)) / Math.max(NEURONS[s.i][3] * SIZE * BIG / l * 1.5, 0.045);
        if (off < close) { close = off; best = { i: s.i, key: `brain${s.i}`, far: l / rig.s, run: () => { about(s.i); klank?.vlieg(s.no, s.c?.klank, s.kind); } }; }
      });
    }
    return best;
  }
  const tap = (ray) => { ray.src?.gamepad?.hapticActuators?.[0]?.pulse?.(0.25, 18); };
  function select(ray) {
    if (dip) return;
    const hit = find(ray);
    if (!hit) return;
    tap(ray);
    if (hit.item?.game) { const k = hit.item.game.keyAt(hit.x, hit.y); if (k >= 0) { hit.item.game.press(k); hit.item.dirty = true; } } else if (hit.item?.kind === 'video') play(hit.item);
    else hit.run?.();
  }
  function play(item) {
    if (!item.video) {
      const v = item.video = Object.assign(document.createElement('video'), { playsInline: true, preload: 'auto', src: item.src });
      v.addEventListener('play', () => sound.duck(true));
      for (const e of ['pause', 'ended']) v.addEventListener(e, () => sound.duck(false));
    }
    if (item.video.paused) item.video.play().catch((e) => console.warn('Video speelt niet:', e)); else item.video.pause();
  }
  function look(frame, s) {
    rays = [];
    for (const src of session.inputSources) {
      if (src.targetRayMode === 'transient-pointer' || src.targetRayMode === 'screen') continue;       // die wijzen alleen op het moment van knijpen of tikken
      const pose = frame.getPose(src.targetRaySpace, ref);
      if (pose) rays.push({ ...rayOf(pose, src), beam: src.targetRayMode === 'tracked-pointer' });
    }
    if (!rays.length && !(pinched && !session.inputSources.length)) rays.push({ o: head.pos, d: head.dir, src: null, beam: false });        // geen controllers: kijken is aanwijzen
    let now = -1, seen = null;
    for (const r of rays) {
      r.hit = dip ? null : find(r);
      if (r.hit && !seen) seen = r.hit;
      if (r.hit?.i !== undefined && now < 0) { now = r.hit.i; if (r.hit.poke && aim !== now) { poke = r.hit.poke; poked = clock; } r.on = true; }
    }
    if (phase === 'look' && now !== aim) { aim = now; if (aim >= 0) { sound.play('touch', aim); rays.filter((r) => r.on).forEach(tap); } } else if (phase !== 'look') aim = -1;
    if (phase === 'brain' && now !== over) { over = now; const c = subjects[over]; if (c) klank?.zweef(c.no, c.power ?? 8, c.kind === 'skill'); }
    // Zonder controllers kies je door even te blijven kijken.
    const hands = session.inputSources.length > 0, able = seen && (seen.run || seen.item?.kind === 'video' || (seen.item?.game && seen.item.game.keyAt(seen.x, seen.y) >= 0));
    const on = able ? seen.item?.game ? `key${seen.item.game.keyAt(seen.x, seen.y)}` : seen.key ?? seen.item : null;
    if (hands || pinched || on === null) dwell = { on: null, t: 0 };
    else if (on !== dwell.on) dwell = { on, t: 0 };
    else if (dwell.t >= 0 && (dwell.t += s) > 1.7) { dwell.t = -1; select(rays[0]); }
    for (const src of session.inputSources) {
      const a = src.gamepad?.axes, x = a ? (a.length > 2 ? a[2] : a[0]) || 0 : 0;
      if (Math.abs(x) < 0.4) stick[src.handedness] = false;
      else if (Math.abs(x) > 0.7 && !stick[src.handedness]) {
        stick[src.handedness] = true;
        if (phase === 'world') step(Math.sign(x));
        else if (['look', 'brain', 'out', 'hole'].includes(phase) && !dip) blink(() => { grab(); rig.turn -= Math.sign(x) * Math.PI / 6; }, 0.09);      // met een klik 30 graden draaien
      }
    }
  }

  // ---------------------------------------------------------------- welke kaarten hangen er nu, en waar
  function gather(s) {
    const list = [];
    if (ui.follow) {                               // de knoppen draaien traag mee als je je omdraait
      const off = wrap(heading(head.dir) - ui.yaw);
      if (Math.abs(off) > 0.9 || ui.turning) { ui.turning = Math.abs(off) > 0.12; ui.yaw += off * (1 - Math.exp(-s * 5)); }
      ui.base = mix3(ui.base, head.pos, 1 - Math.exp(-s * 3));
    }
    for (const item of ui.list) { place(item); item.see = item.hint ? clamp(12 - t) * clamp(t - 0.6) : clamp(t * 2); if (item.see > 0) list.push(item); }
    const toMe = (item, p) => { const d = sub(head.pos, p); item.pos = p; item.zoom = Math.max(1, len(d) / 1.5);      // ver weg groter, dan blijft een naam leesbaar
      item.yaw = heading(d); item.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); };
    if (phase === 'look') tags.forEach((tag, i) => {
      const b = i < books.length ? bookNow(i).pos : [gap.side * (WALL - 0.1), 1.02, gap.z];
      toMe(tag, toRoom(i < books.length ? add(b, [0, 0.52, 0]) : b));
      tag.see = i === aim ? 1 : 0.72; tag.hot = i === aim ? 1 : 0;
      list.push(tag);
    });
    if (phase === 'brain') subjects.forEach((c) => {
      const show = c.kind !== 'skill' || c.i === over || c.i === picked;
      if (!show) return;
      toMe(c.tag, toRoom(add(cell(c.i), [0, NEURONS[c.i][3] * SIZE * BIG * 1.25 + 0.05, 0])));
      c.tag.see = 1; c.tag.hot = c.i === over || c.i === picked ? 1 : 0;
      list.push(c.tag);
    });
    if (phase === 'world') pages.forEach((items, i) => {
      const q = at - i, see = clamp(1 - Math.abs(q) * 2.4) * (t < INTO ? clamp(t / INTO * 2 - 0.6) : 1);
      if (see <= 0) return;
      const base = toRoom(seat(i));
      for (const item of items) {
        const a = Math.PI - item.turn;             // je kijkt langs -z
        item.pos = add(add(base, spin([Math.sin(a), 0, Math.cos(a)], -rig.turn), item.far), [0, 1, 0], item.up);
        item.yaw = a + Math.PI - rig.turn; item.pitch = 0; item.see = see;
        list.push(item);
        if (item.kind === 'video' && (!item.video || item.video.paused)) {
          const m = (item.mark ??= playMark());
          Object.assign(m, { pos: add(item.pos, axesOf(item).n, 0.02), yaw: item.yaw, pitch: 0, see, tag: true });
          list.push(m);
        }
      }
    });
    for (const i of list) {
      prepare(i);
      if (i.kind === 'video' && i.video && !i.video.paused && i.video.readyState > 1) upload(i, i.video, false);
      if (i.game) {
        const h = rays.find((r) => r.hit?.item === i)?.hit, k = h ? i.game.keyAt(h.x, h.y) : -1;
        if (k !== i.over || i.dirty) { i.over = k; i.dirty = false; upload(i, i.game.paint(k)); }
      }
      if (!i.tag) i.hot = i.run && rays.some((r) => r.hit?.item === i) ? 1 : 0;
    }
    return list.sort((a, b) => len(sub(b.pos, head.pos)) - len(sub(a.pos, head.pos)));
  }
  function drawPlates(cam, light) {
    gl.useProgram(prog.plate.p);
    gl.uniform1i(prog.plate.u.uPic, 5);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const i of shownItems) if (i.t) { const { r, u, n } = axesOf(i); plate(cam.clip, model(r, u, n, i.pos), i.w * (i.zoom || 1), i.h * (i.zoom || 1), 0, { see: i.see * light, round: i.round * (i.zoom || 1), hot: i.hot || 0, t: i.t }); }
    if (!dip && !['fall', 'dive', 'book', 'in'].includes(phase) && !move) for (const r of rays) {
      const far = r.hit ? Math.min(r.hit.far, 6) : 2.2, end = add(r.o, r.d, far), toEye = norm(sub(cam.eye, end));
      if (r.beam) {
        const long = Math.min(far, 1.6), mid = add(r.o, r.d, long / 2), side = norm(cross(r.d, sub(cam.eye, mid)));
        plate(cam.clip, model(side, r.d, cross(side, r.d), mid), 0.007, long, 2, { see: light });
      }
      if (r.hit || !r.beam) {
        const x = norm(cross([0, 1, 0], toEye)), big = 0.022 * len(sub(end, cam.eye)), wait_ = !r.src && dwell.t > 0;
        plate(cam.clip, model(x, cross(toEye, x), toEye, end), big, big, 1, { see: light * (r.hit ? 1 : 0.5), fill: wait_ ? dwell.t / 1.7 : r.beam && r.hit ? 1 : 0 });
      }
    }
    gl.disable(gl.BLEND);
  }

  // ================================================================ tempo
  // Komen de beelden te laat, dan minder beeldpunten; gaat het lang goed, dan één keer proberen of het mooier kan.
  let last = 0, beat = 0, lates = 0, frames = 0, calmFrames = 0;
  const failed = new Set();
  function pace(ms) {
    if (ms <= 0 || ms > 200 || session.visibilityState !== 'visible') return;
    if (!session.frameRate) beat = beat ? Math.min(beat * 1.0005, Math.max(ms, 8)) : ms;                 // de bril zegt het niet: het snelste beeld geeft de maat
    const due = session.frameRate ? 1000 / session.frameRate : beat;
    frames++;
    if (ms > due * 1.4) lates++;
    if (frames < 40) return;
    if (lates > 6 && level < QUALITY.length - 1) { failed.add(level); level += lates > 24 ? 2 : 1; level = Math.min(level, QUALITY.length - 1); calmFrames = 0; }
    else if (lates < 2 && (calmFrames += frames) > 400 && level > 0 && !failed.has(level - 1)) { level--; calmFrames = 0; }
    frames = lates = 0;
  }

  let first = null;                                // wat er moet gebeuren zodra we weten waar je hoofd is
  function onFrame(now, frame) {
    const running = frame.session;
    running.requestAnimationFrame(onFrame);
    if (running !== session) return;
    const pose = frame.getViewerPose(ref);
    if (!pose) return;                             // de bril is de weg even kwijt
    const ms = last ? now - last : 0, s = clamp(ms, 0, 50) / 1000;
    last = now;
    pace(ms);
    const m = pose.transform.matrix;
    head = { pos: [m[12], m[13], m[14]], dir: norm([-m[8], -m[9], -m[10]]) };
    if (Math.abs(head.dir[1]) > 0.98) head.dir = norm([-m[8] + m[4] * Math.sign(m[9]), -m[9], -m[10] + m[6] * Math.sign(m[9])]);     // recht omhoog of omlaag kijken heeft geen kompasrichting
    if (first) { const f = first; first = null; f(); }
    look(frame, s);
    const { scene, fade } = tick(s);
    if (!session) return;
    shownItems = gather(s);
    queue.shift()?.();

    count = (count % 16) + 1;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
    const cams = [];
    pose.views.forEach((view, i) => {
      const box = layer.getViewport(view);
      if (!box || !box.width) return;
      const v = view.transform.matrix, p = view.projectionMatrix, q = QUALITY[level], turn = (a) => spin(a, rig.turn);
      const cam = { r: turn([v[0], v[1], v[2]]), u: turn([v[4], v[5], v[6]]), f: turn([-v[8], -v[9], -v[10]]), eye: [v[12], v[13], v[14]], pos: toTrip([v[12], v[13], v[14]]),
        lens: [1 / p[0], 1 / p[5], p[8] / p[0], p[9] / p[5]], clip: times(p, view.transform.inverse.matrix), box };
      cam.e = sized(i, Math.max(16, Math.round(box.width * q.scale / 2) * 2), Math.max(16, Math.round(box.height * q.scale / 2) * 2));
      if (fade > 0) paint(cam.e, scene, cam, clock); else cam.e.seen = null;
      cams.push(cam);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);       // één keer, na al het voorwerk voor beide ogen
    for (const cam of cams) {
      show(cam.e, cam, cam.box, fade, tunnel);
      drawPlates(cam, 1 - smooth(clamp(dark)));
    }
  }

  // ================================================================ de bril op en af
  function where() {
    if (!begun) return { hole: true };
    if (phase === 'out') return { id: 'contact' };
    if (phase === 'in' || phase === 'brain') return { id: gap.id };
    if (phase === 'world') return { id: books[chosen].id, page: goal };
    if (phase === 'book') return { id: books[chosen].id };
    const d = spin(head.dir, rig.turn);
    return phase === 'look' ? { yaw: heading(d), pitch: Math.asin(clamp(d[1], -1, 1)) } : {};
  }
  function finish() {
    const place_ = where();
    pages.flat().forEach(discard); ui.list.forEach(discard); [...tags, ...subjects.map((c) => c.tag)].forEach((i) => { discard(i); i.asked = i.gone = false; });
    pages = []; ui.list = []; queue.length = 0; shownItems = []; wanted = '';
    eyes.forEach((e) => e && empty(e)); eyes = [];
    klank?.aanUit(false); sound.duck(false); sound.play('stopFall'); sound.play('motion', 0);
    session = ref = layer = null; dip = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    ended(place_);
  }

  // Moet meteen in de klik worden aangeroepen; de browser vraagt dan zo nodig om toestemming.
  async function enter() {
    if (session) return false;
    const s = await navigator.xr.requestSession('immersive-vr');
    try {
      const alone = /Android|Quest|OculusBrowser/i.test(navigator.userAgent);          // een bril zonder computer eraan rekent veel minder snel
      const l = new XRWebGLLayer(s, gl, { antialias: false, depth: false, stencil: false, alpha: false });
      if (l.fixedFoveation !== undefined && l.fixedFoveation !== null) l.fixedFoveation = 0.4;
      await s.updateRenderState({ baseLayer: l });
      if (alone && s.supportedFrameRates?.includes?.(72)) s.updateTargetFrameRate(72).catch(() => {});
      ref = await s.requestReferenceSpace('local');
      layer = l; session = s;
      level = alone ? 4 : 1; failed.clear(); frames = lates = calmFrames = last = beat = 0;
    } catch (e) { s.end().catch(() => {}); throw e; }
    s.addEventListener('end', finish);
    s.addEventListener('select', (e) => {
      const pose = e.frame.getPose(e.inputSource.targetRaySpace, ref);
      if (e.inputSource.targetRayMode === 'transient-pointer') pinched = true;
      if (pose && !first) select(rayOf(pose, e.inputSource));
    });
    s.addEventListener('squeeze', () => { if (phase === 'world') closeBook(); else if (phase === 'brain') blink(leaveBrain); });
    dark = 1; dip = null; tunnel = 0; begun = false; pinched = false; outs.fill(0); chosen = aim = -1; leaf = parted = tear = 0; shot = null;
    const place_ = journey.toHeadset();
    first = () => {
      if (place_.hole) return begin();
      begun = true;
      if (place_.id === 'contact') return contact();
      land();                                      // in een boek of bij het brein: daar gaat hij meteen weer naartoe
      const i = [...books, gap].findIndex((f) => f.id === place_.id);
      if (i >= 0) choose(i);
    };
    s.requestAnimationFrame(onFrame);
    return true;
  }
  gl.canvas.addEventListener('webglcontextlost', () => session?.end().catch(() => {}));
  return { enter, get state() { return { phase, t, level, goal, page: at, rig, head, aim, outs, ready }; }, setLevel(v) { level = v; failed.clear(); } };       // state en setLevel zijn om te testen
}
