// Tekent de ruimte met WebGL2: één volledig beeld per frame, plus een gloed eroverheen.
import { VERT, HOLE, TESSERACT, WORLD, BLEND, DOWN, UP, FINAL } from './shaders.js';
import { covers, glyphs, noise, MATERIAL } from './art.js';
import { NEURONS } from './brain-map.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

function basis(from, to, roll = 0) {
  const f = norm(sub(to, from));
  let r = norm(cross(f, [0, 1, 0]));
  let u = cross(r, f);
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll);
    [r, u] = [mix(r.map((v) => v * c), u, s), mix(u.map((v) => v * c), r, -s)];
  }
  return { r, u, f };
}

export function createSpace(canvas, { maxScale = 1.5, xr = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', ...(xr && { xrCompatible: true }) });
  if (!gl) return null;
  const half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  gl.bindVertexArray(gl.createVertexArray());

  // ---------------------------------------------------------------- programma's
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, VERT);
  gl.compileShader(vs);
  function program(src, vert = vs) {
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, src);
    gl.compileShader(fs);
    const p = gl.createProgram();
    gl.attachShader(p, vert);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    return { p, fs, u: null };
  }
  const prog = { hole: program(HOLE), tess: program(TESSERACT), world: program(WORLD), blend: program(BLEND), down: program(DOWN), up: program(UP), final: program(FINAL), material: program(MATERIAL.shader) };

  function finish(o) {
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(o.fs) || gl.getProgramInfoLog(o.p));
    o.u = {};
    const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(o.p, i).name.replace('[0]', '');
      o.u[name] = gl.getUniformLocation(o.p, name);
    }
  }
  async function done(list) {
    if (parallel) while (!list.every((o) => gl.getProgramParameter(o.p, parallel.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 30));
    list.forEach((o) => o.u || finish(o));
  }
  // Het gat is veel sneller klaar dan de kasten; het beginscherm hoeft alleen op het gat te wachten.
  const first = done([prog.hole, prog.blend, prog.down, prog.up, prog.final]);
  const ready = (async () => {
    await first;
    await done(Object.values(prog));
    materials();
  })();

  // ---------------------------------------------------------------- texturen
  const noiseTex = gl.createTexture();
  {
    const n = noise();
    gl.bindTexture(gl.TEXTURE_2D, noiseTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n.size, n.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, n.data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  const artTex = gl.createTexture();
  {
    const art = covers();
    const { width, height } = art[0];
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, artTex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(height)) + 1, gl.RGBA8, width, height, art.length);
    art.forEach((c, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, c));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  const glyphTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, glyphTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, glyphs());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  // Leer, linnen en hout als hoogtekaart met normalen. Eén keer getekend; daarna doet de videokaart de verkleinde versies.
  const matTex = gl.createTexture();
  function materials() {
    const { size, layers } = MATERIAL, o = prog.material, f = gl.createFramebuffer(), sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, matTex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    const high = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, high);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.viewport(0, 0, size, size);
    gl.useProgram(o.p);
    gl.uniform1f(o.u.uSize, size);
    gl.uniform1i(o.u.uHeight, 1);
    for (let i = 0; i < layers; i++) for (let pass = 0; pass < 2; pass++) {
      gl.bindTexture(gl.TEXTURE_2D, pass ? high : null);
      if (pass) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, matTex, 0, i);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, high, 0);
      gl.uniform1i(o.u.uLayer, i);
      gl.uniform1i(o.u.uPass, pass);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(f); gl.deleteTexture(high);
  }

  // Het beeld van de demo van Brein-CV; elke keer dat de demo iets nieuws tekent, komt het hierin.
  const live = { t: gl.createTexture(), w: 0, h: 0 };
  function setLive(source) {
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, live.t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (!live.w) for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    live.w = source.width; live.h = source.height;
  }

  // ---------------------------------------------------------------- tussenbeelden
  const LEVELS = 6;
  let targets = [], raw = null, past = null, portal = null, fresh = true, count = 0;
  function target(w, h) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }

  let scale = 1, W = 1, H = 1;
  function resize() {
    const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, maxScale);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    W = Math.max(2, Math.round(canvas.width * scale));
    H = Math.max(2, Math.round(canvas.height * scale));
    [...targets, raw, past, portal].forEach((t) => { if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } });
    raw = target(W, H); past = target(W, H); portal = target(Math.max(2, W >> 1), Math.max(2, H >> 1)); fresh = true;
    targets = [];
    for (let i = 0, w = W, h = H; i < LEVELS && w > 4 && h > 4; i++, w >>= 1, h >>= 1) targets.push(target(w, h));
  }
  const setScale = (s) => { scale = s; resize(); };

  // ---------------------------------------------------------------- tekenen
  const tex = (unit, kind, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); gl.uniform1i(loc, unit); };
  const draw = (t) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null);
    gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  const inks = NEURONS.flatMap((n) => [...linear(n[5]), n[4]]);

  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

  // De wereld in een boek; plek en kijkrichting zijn in de maten van die wereld.
  function drawWorld(w, view, time, to) {
    const o = prog.world, { r, u, f } = w.axes || basis(w.pos, w.target, w.roll);
    gl.useProgram(o.p);
    gl.uniform2f(o.u.uRes, to.w, to.h);
    gl.uniform3fv(o.u.uCam, w.pos);
    gl.uniformMatrix3fv(o.u.uView, false, [...r, ...u, ...f]);
    gl.uniform1f(o.u.uTan, view.tan);
    gl.uniform1f(o.u.uTime, time);
    gl.uniform1f(o.u.uFade, view.fade);
    gl.uniform2f(o.u.uJitter, halton(count, 2) - 0.5, halton(count, 3) - 0.5);
    gl.uniform2fv(o.u.uShift, view.shift);
    gl.uniform1i(o.u.uKind, w.kind);
    gl.uniform3fv(o.u.uInk, w.ink);
    gl.uniform3fv(o.u.uMark, w.mark);
    gl.uniform1f(o.u.uLoud, w.loud ?? 1);
    tex(0, gl.TEXTURE_2D, glyphTex, o.u.uGlyphs);
    draw(to);
  }

  // Alles wat de kasten en de boeken nodig hebben; ook gebruikt door xr.js.
  function shelves(o, view, door) {
    gl.uniform3fv(o.u.uBook, view.books.flatMap((k) => k.pos));
    gl.uniformMatrix3fv(o.u.uBookAxes, false, view.books.flatMap((k) => k.axes));
    gl.uniform4fv(o.u.uSlot, view.books.flatMap((k) => [...k.slot, k.light]));
    gl.uniform3fv(o.u.uTint, view.books.flatMap((k) => k.tint));
    gl.uniform4fv(o.u.uGap, view.gap);
    gl.uniform1f(o.u.uBehind, view.behind ? 1 : 0);
    gl.uniform4fv(o.u.uCell, view.cells);
    gl.uniform4fv(o.u.uCellInk, inks);
    tex(1, gl.TEXTURE_2D_ARRAY, artTex, o.u.uArt);
    gl.uniform2f(o.u.uLeaf, view.world ? view.world.book : 0, view.world ? view.world.leaf : 0);
    tex(3, gl.TEXTURE_2D, door.t, o.u.uPortal);
    tex(4, gl.TEXTURE_2D_ARRAY, matTex, o.u.uMat);
    gl.uniform1f(o.u.uRelief, view.relief ?? 1);  // 0 = boeken zonder textuur en reliëf (sneller)
    gl.uniform4fv(o.u.uFilm, view.film || [0, 0, 0, 9]);  // eerste getal 0 = geen vlies voor het brein (sneller)
    gl.uniform2fv(o.u.uPoke, view.poke || [0, 0]);
  }

  let seen = null;                                  // de camera van het vorige beeld
  function render(view, time) {
    const was = seen;
    seen = null;
    if (view.world && !view.world.leaf) {           // helemaal in het boek
      count = (count % 16) + 1;
      drawWorld(view.world, view, time, raw);
      return develop(view, time);
    }
    const { r, u, f } = basis(view.pos, view.target, view.roll);
    if (view.world) {                               // door de open bladzijde: dezelfde camera, gemeten vanaf het boek
      const k = view.books[view.world.book], a = [0, 3, 6].map((i) => k.axes.slice(i, i + 3)), into = (p) => a.map((x) => dot(x, p));
      const p = into(sub(view.pos, k.pos)), S = view.world.scale;
      drawWorld({ ...view.world, pos: [p[0] * S, p[1] * S, (p[2] - 0.07) * S], axes: { r: into(r), u: into(u), f: into(f) } }, view, time, portal);
    }
    const uView = new Float32Array([...r, ...u, ...f]);
    const inside = view.inside;
    const o = inside ? prog.tess : prog.hole;
    gl.useProgram(o.p);
    gl.uniform2f(o.u.uRes, W, H);
    gl.uniform3fv(o.u.uCam, view.pos);
    gl.uniformMatrix3fv(o.u.uView, false, uView);
    gl.uniform1f(o.u.uTan, view.tan);
    gl.uniform1f(o.u.uTime, time);
    gl.uniform1f(o.u.uFade, view.fade);
    count = (count % 16) + 1;
    gl.uniform2f(o.u.uJitter, halton(count, 2) - 0.5, halton(count, 3) - 0.5);
    gl.uniform1i(o.u.uSteps, view.steps || 170);
    tex(0, gl.TEXTURE_2D, noiseTex, o.u.uNoise);
    gl.uniform2fv(o.u.uShift, view.shift);
    if (inside) {
      shelves(o, view, portal);
      const eye = basis(view.brain.pos, view.brain.target);
      gl.uniform3fv(o.u.uBrainEye, view.brain.pos);
      gl.uniformMatrix3fv(o.u.uBrainView, false, [...eye.r, ...eye.u, ...eye.f]);
      gl.uniform1f(o.u.uZoom, view.zoom);
      gl.uniform4f(o.u.uLiveMix, live.w ? view.live : 0, view.brain.tan, live.w ? live.w / live.h : 1, view.shine);
      tex(2, gl.TEXTURE_2D, live.t, o.u.uLive);
      seen = { r, u, f, pos: view.pos, tan: view.tan, shift: view.shift };
    } else { gl.uniform1f(o.u.uDisk, view.disk); gl.uniform1f(o.u.uStars, view.stars ?? 1); }
    draw(raw);
    develop(view, time, was);
  }

  // Van ruw beeld naar scherm: uitmiddelen, gloed en kleur.
  function develop(view, time, was) {
    [targets[0], past] = [past, targets[0]];   // het vorige beeld wordt het verleden
    gl.useProgram(prog.blend.p);
    gl.uniform1f(prog.blend.u.uKeep, fresh ? 0 : view.keep);
    const now = seen, still = was && now && len(sub(was.pos, now.pos)) < 0.03;    // bij grote sprongen klopt meedraaien niet
    gl.uniform3f(prog.blend.u.uLens, still ? now.tan : 0, ...(still ? now.shift : [0, 0]));
    if (still) {
      gl.uniformMatrix3fv(prog.blend.u.uTurn, false, [now.r, now.u, now.f].flatMap((a) => [dot(was.r, a), dot(was.u, a), dot(was.f, a)]));
      gl.uniform3f(prog.blend.u.uLensPast, was.tan, ...was.shift);
    }
    tex(0, gl.TEXTURE_2D, raw.t, prog.blend.u.uNow);
    tex(1, gl.TEXTURE_2D, past.t, prog.blend.u.uPast);
    draw(targets[0]);
    fresh = false;

    gl.useProgram(prog.down.p);
    for (let i = 1; i < targets.length; i++) {
      gl.uniform2f(prog.down.u.uPx, 1 / targets[i].w, 1 / targets[i].h);
      gl.uniform1f(prog.down.u.uFirst, i === 1 ? 1 : 0);
      tex(0, gl.TEXTURE_2D, targets[i - 1].t, prog.down.u.uTex);
      draw(targets[i]);
    }
    gl.useProgram(prog.up.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = targets.length - 1; i > 1; i--) {
      const d = targets[i - 1];
      gl.uniform2f(prog.up.u.uPx, 1 / d.w, 1 / d.h);
      gl.uniform1f(prog.up.u.uGain, 0.72);
      tex(0, gl.TEXTURE_2D, targets[i].t, prog.up.u.uTex);
      draw(d);
    }
    gl.disable(gl.BLEND);

    gl.useProgram(prog.final.p);
    gl.uniform2f(prog.final.u.uPx, 1 / canvas.width, 1 / canvas.height);
    gl.uniform1f(prog.final.u.uTime, time);
    gl.uniform1f(prog.final.u.uRush, view.rush || 0);
    tex(0, gl.TEXTURE_2D, targets[0].t, prog.final.u.uScene);
    tex(1, gl.TEXTURE_2D, targets[1].t, prog.final.u.uBloom);
    draw(null);
  }

  // Waar op het scherm valt een punt in de ruimte? Alleen voor binnen, waar het licht rechtdoor gaat.
  function locate(view, point) {
    const { r, u, f } = basis(view.pos, view.target, view.roll);
    const d = sub(point, view.pos), z = dot(d, f);
    const x = dot(d, r) / z / view.tan - view.shift[0], y = dot(d, u) / z / view.tan - view.shift[1];
    return { x: 0.5 + (x * canvas.height) / canvas.width / 2, y: 0.5 - y / 2, unit: 1 / z / view.tan / 2, hidden: z < 0.05 };
  }

  return { first, ready, render, resize, setScale, setLive, locate, get scale() { return scale; }, gl,
    // voor xr.js, dat met dezelfde texturen per oog tekent
    parts: { program, done, target, tex, shelves, halton, noiseTex, glyphTex } };
}
