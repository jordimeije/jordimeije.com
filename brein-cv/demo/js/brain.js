import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const BG = 0x02040b;
const FOG = 0.0042;
const DIM_OTHERS = 0.14;
const UP = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

// Doorschijnend celmembraan: helder aan de randen, met een gloeiende kern.
const MEMBRANE_VS = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  varying float vDepth;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vP = (modelMatrix * vec4(position, 1.0)).xyz;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const MEMBRANE_FS = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uCore;
  uniform float uDim;
  uniform float uFog;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  varying float vDepth;
  void main() {
    float facing = abs(dot(normalize(vN), normalize(vV)));
    float rim = pow(1.0 - facing, 2.2);
    float fibre = 0.8 + 0.2 * sin(dot(vP, vec3(2.3, 3.1, 1.7)) + uTime * 0.8);
    vec3 col = uColor * (0.18 + rim * 1.5) * fibre + vec3(1.0) * pow(facing, 5.0) * uCore;
    float fog = exp(-pow(vDepth * uFog, 2.0));
    float a = uOpacity * (0.3 + rim) * uDim * fog;
    gl_FragColor = vec4(col, a);
  }`;

// Lichtpuntjes: sterren, vonken en signalen.
const POINTS_VS = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uScale;
  uniform float uFog;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(aSize * uScale / -mv.z, 64.0);
    float tw = mix(1.0, 0.45 + 0.55 * sin(uTime * (0.5 + fract(aPhase * 7.13) * 1.8) + aPhase * 6.2831), uTwinkle);
    vA = tw * exp(-pow(-mv.z * uFog, 2.0));
    vColor = aColor;
  }`;

const POINTS_FS = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vA;
  void main() {
    float a = texture2D(uMap, gl_PointCoord).a * vA;
    gl_FragColor = vec4(vColor, a);
  }`;

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clampLevel = (v) => Math.min(10, Math.max(1, Number(v) || 1));

function makeGlowTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.12, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.2)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

export async function createBrain(container, { profiel, categorieen, verbindingen = [] }, handlers = {}, { meteen = false } = {}) {
  // Het brein bouwen kost op een telefoon een paar seconden. Tussendoor laten we de pagina even ademen,
  // zodat knoppen en het zwarte gat gewoon blijven werken.
  let beurt = performance.now();
  const adem = () => (performance.now() - beurt < 12 ? null : new Promise((r) => setTimeout(() => { beurt = performance.now(); r(); })));

  const rand = mulberry32(0xb2a1);
  const rr = (a, b) => a + (b - a) * rand();
  const randUnit = () => {
    const u = rr(-1, 1);
    const th = rr(0, TAU);
    const s = Math.sqrt(1 - u * u);
    return new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
  };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(0x000103, 1); // wordt na de output-pass zichtbaar als diep nachtblauw
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(innerWidth, innerHeight);
  labelRenderer.domElement.className = 'labels';
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(BG, FOG);

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 2000);
  camera.position.set(40, 90, 380);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 6;
  controls.maxDistance = 420;
  controls.autoRotateSpeed = 0.35;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.4, 0.28);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const shared = { uTime: { value: 0 }, uFog: { value: FOG }, uScale: { value: 1 } };
  const glowTex = makeGlowTexture();

  const membrane = (color, opacity, dim, core = 0) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
        uCore: { value: core },
        uDim: dim,
        uTime: shared.uTime,
        uFog: shared.uFog,
      },
      vertexShader: MEMBRANE_VS,
      fragmentShader: MEMBRANE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

  const glowSprite = (color, size, opacity) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    s.scale.setScalar(size);
    return s;
  };

  // ---------------------------------------------------------------- geometry helpers
  function organicCurve(a, b, wiggle, n = 4) {
    const pts = [a.clone()];
    const len = a.distanceTo(b);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      pts.push(a.clone().lerp(b, t).addScaledVector(randUnit(), len * wiggle * Math.sin(Math.PI * t)));
    }
    pts.push(b.clone());
    return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  }

  // TubeGeometry met een straal die langs de curve verloopt.
  function taperedTube(curve, radius, segs, radial, taper) {
    const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
    const pos = g.attributes.position;
    const p = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const s = taper(i / segs);
      curve.getPointAt(i / segs, c);
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j;
        p.fromBufferAttribute(pos, k).sub(c).multiplyScalar(s).add(c);
        pos.setXYZ(k, p.x, p.y, p.z);
      }
    }
    g.deleteAttribute('uv');
    return g;
  }

  // Bol die uitstulpt richting elke verbinding, zodat het cellichaam in de uitlopers overloopt.
  function somaGeometry(radius, dirs, detail) {
    let g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const ph = [rr(0, TAU), rr(0, TAU), rr(0, TAU)];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      let s = 1 + 0.08 * Math.sin(v.x * 4 + ph[0]) * Math.sin(v.y * 4 + ph[1]) * Math.sin(v.z * 4 + ph[2]);
      for (const d of dirs) s += Math.pow(Math.max(v.dot(d), 0), 10) * 0.9;
      v.multiplyScalar(s * radius);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  const sparkles = [];
  function branch(out, start, dir, len, rad, depth) {
    const end = start.clone().addScaledVector(dir, len);
    const curve = organicCurve(start, end, 0.18);
    out.push(taperedTube(curve, rad, 16, 6, (t) => Math.max(0.08, 1 - t * 0.92)));
    if (depth > 0) {
      const n = rand() < 0.55 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const t0 = rr(0.45, 0.9);
        const nd = dir.clone().addScaledVector(randUnit(), 0.9).normalize();
        branch(out, curve.getPointAt(t0), nd, len * rr(0.45, 0.7), rad * (1 - t0 * 0.92) * 0.9, depth - 1);
      }
    } else if (rand() < 0.35) {
      sparkles.push(end);
    }
  }

  // ---------------------------------------------------------------- nodes & links
  const nodes = new Map();
  const links = [];
  const hubDim = { value: 1, target: 1 };
  const bgDim = { value: 1, target: 1 };
  const catDim = new Map();
  const kantVan = (c) => (c.kant === 'persoonlijk' ? 'persoonlijk' : 'zakelijk');

  const addNode = (n) => {
    Object.assign(n, { links: [], phase: rr(0, TAU), h: 0 });
    nodes.set(n.id, n);
    return n;
  };

  const hub = addNode({
    id: 'hub', type: 'hub', naam: profiel.naam, kleur: '#a8e1ff', intensiteit: 10,
    pos: new THREE.Vector3(), radius: 4.4, dimU: hubDim, key: 'hub',
  });

  for (const kant of ['zakelijk', 'persoonlijk']) {
    const list = categorieen.filter((c) => kantVan(c) === kant);
    const sgn = kant === 'zakelijk' ? -1 : 1;
    const off = rr(0, TAU);
    list.forEach((c, i) => {
      const dim = { value: 1, target: 1 };
      catDim.set(c.id, dim);
      const ci = clampLevel(c.intensiteit);
      const theta = off + (i / list.length) * TAU + rr(-0.3, 0.3);
      const phi = rr(0.8, 1.15); // hoek vanaf de x-as: links = zakelijk, rechts = persoonlijk
      const pos = new THREE.Vector3(
        sgn * Math.cos(phi),
        Math.sin(phi) * Math.cos(theta) * 0.85,
        Math.sin(phi) * Math.sin(theta),
      ).multiplyScalar(rr(40, 48));
      const cat = addNode({
        id: `cat:${c.id}`, type: 'cat', naam: c.naam, kleur: c.kleur, intensiteit: ci, cat: c,
        pos, radius: 1.9 + ci * 0.14, dimU: dim, key: c.id,
      });
      links.push({ a: hub, b: cat, radius: 0.18 + ci * 0.075, dim, key: c.id, color: new THREE.Color(c.kleur), kind: 'main', level: ci });

      const outDir = pos.clone().normalize();
      const u = new THREE.Vector3().crossVectors(outDir, Math.abs(outDir.y) < 0.9 ? UP : X_AXIS).normalize();
      const v = new THREE.Vector3().crossVectors(outDir, u);
      const skills = c.skills || [];
      const a0 = rr(0, TAU);
      skills.forEach((s, j) => {
        const si = clampLevel(s.intensiteit);
        const a = a0 + (j / skills.length) * TAU + rr(-0.25, 0.25);
        const spread = rr(0.8, 1.2);
        const d = outDir.clone().multiplyScalar(0.85)
          .addScaledVector(u, Math.cos(a) * spread)
          .addScaledVector(v, Math.sin(a) * spread)
          .normalize();
        const sk = addNode({
          id: `skill:${c.id}:${j}`, type: 'skill', naam: s.naam, kleur: c.kleur, intensiteit: si, cat: c, skill: s, parent: cat,
          pos: pos.clone().addScaledVector(d, rr(11, 16)), radius: 0.6 + si * 0.075, dimU: dim, key: c.id,
        });
        links.push({ a: cat, b: sk, radius: 0.06 + si * 0.045, dim, key: c.id, color: new THREE.Color(c.kleur), kind: 'skill', level: si });
      });
    });
  }

  const crossDims = [];
  verbindingen.forEach(([aId, bId, w = 3], i) => {
    const a = nodes.get(`cat:${aId}`);
    const b = nodes.get(`cat:${bId}`);
    if (!a || !b) return;
    const dim = { value: 1, target: 1, cats: [aId, bId] };
    crossDims.push(dim);
    const color = new THREE.Color(a.kleur).lerp(new THREE.Color(b.kleur), 0.5);
    links.push({ a, b, radius: 0.07 + clampLevel(w) * 0.035, dim, key: `cross${i}`, color, kind: 'cross', level: clampLevel(w) });
  });

  const tubeLists = new Map();
  const tubeList = (key) => {
    if (!tubeLists.has(key)) tubeLists.set(key, []);
    return tubeLists.get(key);
  };
  const pulsePaths = [];
  const linkTaper = (t) => 0.45 + 1.1 * Math.exp(-t * 10) + 0.8 * Math.exp(-(1 - t) * 10);

  for (const L of links) {
    await adem();
    const dir = L.b.pos.clone().sub(L.a.pos).normalize();
    const start = L.a.pos.clone().addScaledVector(dir, L.a.radius * 0.5);
    const end = L.b.pos.clone().addScaledVector(dir, -L.b.radius * 0.5);
    if (L.kind === 'cross') {
      // Boog buitenom, zodat dwarsverbindingen niet door het centrum lopen.
      const mid = start.clone().add(end).multiplyScalar(0.5);
      if (mid.length() < 1) mid.copy(randUnit());
      mid.setLength(Math.max(start.length(), end.length()) * 1.08 + 6);
      L.curve = new THREE.CatmullRomCurve3([
        start,
        start.clone().lerp(mid, 0.5).addScaledVector(randUnit(), 4),
        mid,
        mid.clone().lerp(end, 0.5).addScaledVector(randUnit(), 4),
        end,
      ], false, 'centripetal');
    } else {
      L.curve = organicCurve(start, end, L.kind === 'main' ? 0.09 : 0.12);
    }
    L.a.links.push(L.curve.getPointAt(0.06).sub(L.a.pos).normalize());
    L.b.links.push(L.curve.getPointAt(0.94).sub(L.b.pos).normalize());
    tubeList(L.key).push(taperedTube(L.curve, L.radius, L.kind === 'skill' ? 48 : 96, 10, linkTaper));

    const length = L.curve.getLength();
    const unitsPerSec = L.kind === 'main' ? 6 + L.level * 0.9 : L.kind === 'skill' ? 4 + L.level * 0.8 : 5;
    pulsePaths.push({
      curve: L.curve,
      node: L.b,
      dim: L.dim,
      color: L.color.clone().lerp(new THREE.Color('#ffffff'), 0.35),
      speed: unitsPerSec / length,
      n: L.kind === 'main' ? 1 + Math.round(L.level / 3) : L.kind === 'skill' ? 1 + Math.floor(L.level / 4) : 2,
      size: L.kind === 'main' ? 2.4 : 1.5,
    });
  }

  // ---------------------------------------------------------------- neuron bodies
  const nodeGroup = new THREE.Group();
  scene.add(nodeGroup);
  const hitMeshes = [];
  const hitGeo = new THREE.SphereGeometry(1, 12, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const somaMats = new Map();
  const tubeMats = new Map();
  const colorOf = (key) => (key === 'hub' ? hub.kleur : categorieen.find((c) => c.id === key).kleur);
  const dimOf = (key) => (key === 'hub' ? hubDim : catDim.get(key));

  for (const node of nodes.values()) {
    await adem();
    const { key } = node;
    if (!somaMats.has(key)) somaMats.set(key, membrane(colorOf(key), 0.7, dimOf(key), key === 'hub' ? 0.3 : 0.18));
    const extra = node.type === 'hub' ? 9 : node.type === 'cat' ? 5 : 2;
    const dendDirs = Array.from({ length: extra }, randUnit);
    const soma = new THREE.Mesh(
      somaGeometry(node.radius, [...node.links, ...dendDirs], node.type === 'skill' ? 3 : 5),
      somaMats.get(key),
    );
    for (const d of dendDirs) {
      branch(
        tubeList(key),
        node.pos.clone().addScaledVector(d, node.radius * 0.7),
        d,
        node.radius * rr(2.2, 3.8),
        node.radius * 0.22,
        node.type === 'skill' ? 1 : 2,
      );
    }

    const g = new THREE.Group();
    g.position.copy(node.pos);
    const glowBase = node.type === 'hub' ? 0.2 : node.type === 'cat' ? 0.2 : 0.18;
    const glowSize = node.radius * (node.type === 'hub' ? 6 : 6.5);
    const glow = glowSprite(node.kleur, glowSize, glowBase);
    const core = glowSprite('#ffffff', node.radius * 1.1, 0.5);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.scale.setScalar(Math.max(node.radius * 1.8, 2.2));
    hit.userData.node = node;
    hitMeshes.push(hit);
    g.add(soma, glow, core, hit);

    const el = document.createElement('button');
    el.type = 'button';
    el.className = `label ${node.type}`;
    el.textContent = node.naam;
    el.style.setProperty('--c', node.kleur);
    el.addEventListener('click', () => handlers.onSelect?.(node));
    // De naam hoort bij het neuron. Anders verdwijnt hij zodra je hem aanwijst, komt hij terug, en blijft dat knipperen.
    el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') setHover(node, e.clientX, e.clientY); });
    el.addEventListener('pointerleave', (e) => { setHover(e.relatedTarget === canvas ? pick(e) : null, e.clientX, e.clientY); });
    const label = new CSS2DObject(el);
    label.position.set(0, node.radius * 1.7 + (node.type === 'skill' ? 0.6 : 1.4), 0);
    g.add(label);

    Object.assign(node, { group: g, soma, glow, core, glowBase, glowSize, labelEl: el, label });
    nodeGroup.add(g);
  }

  // ---------------------------------------------------------------- background web
  const bgPos = [];
  const bgList = tubeList('bg');
  for (let i = 0; i < 22; i++) {
    await adem();
    const p = randUnit().multiplyScalar(rr(80, 190));
    p.y *= 0.7;
    bgPos.push(p);
    const dirs = Array.from({ length: 3 + Math.floor(rand() * 3) }, randUnit);
    const r = rr(1.2, 2.4);
    const sg = somaGeometry(r, dirs, 3);
    sg.translate(p.x, p.y, p.z);
    bgList.push(sg);
    for (const d of dirs) branch(bgList, p.clone().addScaledVector(d, r * 0.7), d, r * rr(3, 6), r * 0.25, 1);
    const s = glowSprite('#3d8fe0', r * 7, 0.22);
    s.position.copy(p);
    scene.add(s);
  }
  const catNodes = [...nodes.values()].filter((n) => n.type === 'cat');
  bgPos.forEach((p, i) => {
    const near = bgPos
      .map((q, j) => ({ j, d: p.distanceTo(q) }))
      .filter((o) => o.j > i)
      .sort((x, y) => x.d - y.d)
      .slice(0, 1);
    const targets = near.map((o) => bgPos[o.j]);
    if (rand() < 0.3 && catNodes.length) {
      targets.push(catNodes.reduce((best, c) => (c.pos.distanceTo(p) < best.pos.distanceTo(p) ? c : best)).pos);
    }
    for (const q of targets) {
      const curve = organicCurve(p, q, 0.12);
      // Alleen verbindingen waar ook een signaal overheen loopt, geen dode draden.
      bgList.push(taperedTube(curve, 0.13, 48, 6, linkTaper));
      pulsePaths.push({
        curve, dim: bgDim, speed: 5 / curve.getLength(), n: 1, size: 1.3,
        color: new THREE.Color(rand() < 0.5 ? '#ffb070' : '#7cc4ff'),
      });
    }
  });

  for (const [key, list] of tubeLists) {
    await adem();
    const merged = mergeGeometries(list);
    list.forEach((geo) => geo.dispose());
    if (!merged) continue;
    let mat;
    if (key === 'bg') mat = membrane('#2e6fc9', 0.55, bgDim, 0.25);
    else if (key.startsWith('cross')) {
      const L = links.find((l) => l.key === key);
      mat = membrane(L.color, 0.6, L.dim);
    } else mat = membrane(colorOf(key), 0.65, dimOf(key));
    tubeMats.set(key, mat);
    scene.add(new THREE.Mesh(merged, mat));
  }

  // Dunne vezels op de achtergrond.
  const fibrePts = [];
  for (let i = 0; i < 45; i++) {
    const a = randUnit().multiplyScalar(rr(30, 200));
    const curve = organicCurve(a, a.clone().addScaledVector(randUnit(), rr(30, 90)), 0.25);
    const pts = curve.getPoints(24);
    for (let k = 0; k < pts.length - 1; k++) fibrePts.push(pts[k], pts[k + 1]);
  }
  scene.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(fibrePts),
    new THREE.LineBasicMaterial({ color: 0x2f6fb0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }),
  ));

  // ---------------------------------------------------------------- points (stars, sparkles, pulses)
  function pointsMaterial(twinkle) {
    return new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTex }, uTime: shared.uTime, uScale: shared.uScale, uFog: shared.uFog, uTwinkle: { value: twinkle } },
      vertexShader: POINTS_VS,
      fragmentShader: POINTS_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  function pointCloud(count, twinkle) {
    const geo = new THREE.BufferGeometry();
    const attr = (name, size) => {
      const a = new THREE.BufferAttribute(new Float32Array(count * size), size);
      geo.setAttribute(name, a);
      return a;
    };
    const cloud = { pos: attr('position', 3), col: attr('aColor', 3), size: attr('aSize', 1), phase: attr('aPhase', 1) };
    cloud.points = new THREE.Points(geo, pointsMaterial(twinkle));
    cloud.points.frustumCulled = false;
    scene.add(cloud.points);
    return cloud;
  }

  const palette = ['#6fb7ff', '#6fb7ff', '#9fd4ff', '#4f8fff', '#ffae6b', '#ffcf9a'].map((c) => new THREE.Color(c));
  const starCount = 1800 + 400 + sparkles.length;
  const stars = pointCloud(starCount, reduceMotion ? 0 : 1);
  for (let i = 0; i < starCount; i++) {
    let p;
    let size;
    if (i < 1800) { p = randUnit().multiplyScalar(rr(60, 480)); size = rr(0.6, 2.2); }
    else if (i < 2200) { p = randUnit().multiplyScalar(rr(8, 95)); size = rr(0.3, 1.1); }
    else { p = sparkles[i - 2200]; size = rr(0.5, 1.2); }
    const c = palette[Math.floor(rand() * palette.length)];
    stars.pos.setXYZ(i, p.x, p.y, p.z);
    stars.col.setXYZ(i, c.r, c.g, c.b);
    stars.size.setX(i, size);
    stars.phase.setX(i, rand());
  }

  const pulses = [];
  const motionScale = reduceMotion ? 0.25 : 1;
  for (const path of pulsePaths) {
    for (let k = 0; k < path.n; k++) pulses.push({ path, t: rand(), dir: rand() < 0.75 ? 1 : -1 });
  }
  const pulseCloud = pointCloud(pulses.length, 0);
  pulses.forEach((p, i) => pulseCloud.size.setX(i, p.path.size * rr(0.8, 1.2)));

  // ---------------------------------------------------------------- camera & focus
  let anim = null;
  let selected = hub;
  let focusedCat = null;
  let hovered = null;
  let lastInteract = performance.now();
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const viewScale = () => Math.max(1, 1.15 / camera.aspect);

  function flyTo(target, camPos, dur = 1.6) {
    anim = { t: 0, dur, fromT: controls.target.clone(), toT: target, fromC: camera.position.clone(), toC: camPos };
  }
  function homePosition() {
    const dist = Math.max(130, 70 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    return new THREE.Vector3(0, 0.18, 1).normalize().multiplyScalar(dist);
  }

  function updateLabels() {
    for (const n of nodes.values()) {
      if (n.type === 'skill') {
        const show = focusedCat === n.cat.id || hovered === n || (hovered?.type === 'cat' && hovered.cat.id === n.cat.id);
        n.labelEl.classList.toggle('show', show);
      } else if (n.type === 'cat') {
        n.labelEl.classList.toggle('dim', focusedCat !== null && focusedCat !== n.cat.id);
      }
      n.labelEl.classList.toggle('active', n === selected);
    }
  }

  // Op een klein scherm vallen namen al snel over elkaar. Dan schuift de onderste een stukje omlaag.
  const klein = matchMedia('(max-width: 760px), (max-height: 560px)');
  klein.addEventListener('change', () => { for (const n of nodes.values()) { n.zak = 0; n.labelEl.style.translate = ''; } });
  function uitElkaar() {
    const rij = [];
    for (const n of nodes.values()) {
      if (n.type === 'skill' ? !n.labelEl.classList.contains('show') : n.labelEl.classList.contains('dim')) continue;
      const p = n.labelEl.style.display === 'none' ? null : tmp.setFromMatrixPosition(n.label.matrixWorld).project(camera);
      if (p) rij.push({ n, x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, w: n.labelEl.offsetWidth });
    }
    rij.sort((a, b) => a.y - b.y).forEach((a, i) => {
      const was = a.y;
      for (const b of rij.slice(0, i)) if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 8 && a.y < b.y + 19) a.y = b.y + 19;
      a.n.zak = (a.n.zak || 0) + (a.y - was - (a.n.zak || 0)) * 0.15;
      a.n.labelEl.style.translate = `0 ${a.n.zak.toFixed(1)}px`;
    });
  }

  function focus(id) {
    const node = nodes.get(id);
    if (!node) return;
    selected = node;
    focusedCat = node.type === 'hub' ? null : node.cat.id;
    for (const [cid, d] of catDim) d.target = focusedCat === null || cid === focusedCat ? 1 : DIM_OTHERS;
    for (const d of crossDims) d.target = focusedCat === null || d.cats.includes(focusedCat) ? 1 : DIM_OTHERS;
    bgDim.target = focusedCat === null ? 1 : 0.55;
    updateLabels();

    // Kijk schuin van opzij, zodat het neuron niet op één lijn ligt met zijn ouder
    // (anders stapelen de gloeiende cellichamen zich op tot één witte vlek).
    const sideView = (target, axis, along, dist) => {
      const side = new THREE.Vector3().crossVectors(axis, UP);
      if (side.lengthSq() < 1e-4) side.crossVectors(axis, X_AXIS);
      side.normalize();
      if (side.dot(camera.position.clone().sub(target)) < 0) side.negate();
      const dir = axis.clone().multiplyScalar(along).addScaledVector(side, 0.85).addScaledVector(UP, 0.3).normalize();
      flyTo(target, target.clone().addScaledVector(dir, dist));
    };
    const k = viewScale();
    if (node.type === 'hub') {
      flyTo(new THREE.Vector3(), homePosition(), 1.8);
    } else if (node.type === 'cat') {
      const out = node.pos.clone().normalize();
      sideView(node.pos.clone().addScaledVector(out, 6), out, 0.55, 42 * k);
    } else {
      sideView(node.pos.clone(), node.pos.clone().sub(node.parent.pos).normalize(), 0.4, 16 * k);
    }
    controls.autoRotate = false;
    lastInteract = performance.now();
  }

  // ---------------------------------------------------------------- interaction
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const canvas = renderer.domElement;

  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    const live = hits.find((h) => h.object.userData.node.dimU.target > 0.5);
    return (live || hits[0])?.object.userData.node ?? null;
  }
  function setHover(node, x, y) {
    if (node !== hovered) {
      hovered = node;
      canvas.style.cursor = node ? 'pointer' : '';
      updateLabels();
    }
    handlers.onHover?.(node, x, y);
  }

  let down = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || down) return;
    setHover(pick(e), e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', (e) => { if (!e.relatedTarget?.closest?.('.label')) setHover(null); });
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved < (e.pointerType === 'touch' ? 14 : 6)) {
      const node = pick(e);
      if (node) handlers.onSelect?.(node);
    }
  });
  controls.addEventListener('start', () => {
    lastInteract = performance.now();
    controls.autoRotate = false;
    anim = null;
  });

  // Schuift het beeldcentrum opzij wanneer een paneel (rechts of onderin) een deel van het beeld bedekt.
  const inset = { x: 0, y: 0, tx: 0, ty: 0 };
  function applyInset() {
    if (inset.x < 0.5 && inset.y < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(innerWidth, innerHeight, inset.x / 2, inset.y / 2, innerWidth, innerHeight);
  }

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    camera.aspect = w / h;
    applyInset();
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    // de gloed blijft even breed als we fijner tekenen dan het scherm (achter de boekenkast)
    const g = Math.min(renderer.getPixelRatio(), devicePixelRatio, 2);
    bloom.setSize(w * g, h * g);
    labelRenderer.setSize(w, h);
    shared.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- loop
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3();
  const dims = [hubDim, bgDim, ...catDim.values(), ...crossDims];

  function tick() {
    if (handlers.pauze?.()) { requestAnimationFrame(tick); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    shared.uTime.value = t;

    for (const d of dims) d.value += (d.target - d.value) * Math.min(1, dt * 4);

    for (const n of nodes.values()) {
      const dim = n.dimU.value;
      n.h += ((n === hovered || n === selected ? 1 : 0) - n.h) * Math.min(1, dt * 8);
      n.glow.material.opacity = n.glowBase * dim * (1 + n.h * 0.9);
      n.glow.scale.setScalar(n.glowSize * (1 + n.h * 0.35));
      n.core.material.opacity = 0.5 * dim;
      n.soma.scale.setScalar(1 + 0.035 * Math.sin(t * 1.3 + n.phase) * motionScale + n.h * 0.12);
    }

    pulses.forEach((p, i) => {
      p.t += dt * p.path.speed * p.dir * motionScale;
      const aan = p.t > 1 || p.t < 0;
      if (p.t > 1) p.t -= 1;
      if (p.t < 0) p.t += 1;
      if (aan && p.path.node && p.path.dim.value > 0.5) handlers.onSignal?.(p.path.node, tmp.copy(p.path.node.pos).project(camera).x);
      p.path.curve.getPointAt(p.t, tmp);
      pulseCloud.pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
      const k = p.path.dim.value * Math.sqrt(Math.sin(Math.PI * p.t));
      const c = p.path.color;
      pulseCloud.col.setXYZ(i, c.r * k, c.g * k, c.b * k);
    });
    pulseCloud.pos.needsUpdate = true;
    pulseCloud.col.needsUpdate = true;

    if (Math.abs(inset.tx - inset.x) + Math.abs(inset.ty - inset.y) > 0.5) {
      inset.x += (inset.tx - inset.x) * Math.min(1, dt * 5);
      inset.y += (inset.ty - inset.y) * Math.min(1, dt * 5);
      applyInset();
    }

    if (anim) {
      anim.t += dt / anim.dur;
      const k = ease(Math.min(anim.t, 1));
      controls.target.lerpVectors(anim.fromT, anim.toT, k);
      camera.position.lerpVectors(anim.fromC, anim.toC, k);
      if (anim.t >= 1) anim = null;
    }
    if (!reduceMotion && selected === hub && !anim && performance.now() - lastInteract > 5000) controls.autoRotate = true;

    controls.update();
    composer.render();
    handlers.onBeeld?.(canvas);
    if (!handlers.zonderNamen?.()) { labelRenderer.render(scene, camera); if (klein.matches) uitElkaar(); }
    requestAnimationFrame(tick);
  }

  // De shaders alvast laten klaarmaken (voor het tussenbeeld waar RenderPass in tekent), anders stokt het eerste beeld.
  try {
    renderer.setRenderTarget(composer.renderTarget1);
    const klaar = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await klaar;
  } catch { renderer.setRenderTarget(null); }
  resize();                                        // het scherm kan intussen gedraaid zijn

  if (meteen) { camera.position.copy(homePosition()); controls.update(); }
  else flyTo(new THREE.Vector3(), homePosition(), reduceMotion ? 0.01 : 3.4);
  updateLabels();
  tick();

  return {
    getNode: (id) => nodes.get(id),
    focus,
    setScherpte(r) {
      renderer.setPixelRatio(r);
      composer.setPixelRatio(r);
      resize();
    },
    setInset(right = 0, bottom = 0) {
      inset.tx = right;
      inset.ty = bottom;
    },
  };
}
