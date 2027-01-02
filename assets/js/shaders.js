// De shaders van de hoofdpagina. Alles is ruimte in eenheden van de Schwarzschildstraal:
// de horizon ligt op r = 1, de fotonenring op r = 1,5 en de schijf begint op r = 3.
import { BOOKS, SPINES } from './art.js';
import { NEURONS } from './brain-map.js';

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 outColor;
#define PIXEL (2.0 * uTan / uRes.y)
#define FAR_AWAY(x)
#define ALPHA 1.0
#ifdef VR                                        // zie forVR(): dezelfde shaders, maar dan per oog van een bril
uniform vec4 uEye;                               // tangens van de halve beeldhoek per as, en hoe scheef dit oog kijkt
const float SHARP = 0.5;                         // midden in beeld liggen de beeldpunten 1/SHARP keer zo dicht op elkaar als gemiddeld
float gGrow = 1.0, gFar = 500.0;                 // hoeveel groter dit beeldpunt is; hoe ver weg je hier kijkt
vec2 aim() { return -uEye.zw / uEye.xy; }
vec2 reach(vec2 x, vec2 c) { return mix(1.0 + c, 1.0 - c, step(c, x)); }
vec2 spread(vec2 u) {                            // van plek in ons beeld (-1 tot 1) naar plek op het scherm van de bril
  vec2 c = aim(), h = reach(u, c), s = (u - c) / h, k = 1.0 - (1.0 - SHARP) * abs(s);
  gGrow = SHARP / min(k.x * k.x, k.y * k.y);
  return c + h * SHARP * s / k;
}
vec2 pack(vec2 x) { vec2 c = aim(), h = reach(x, c), s = (x - c) / h; return c + h * s / (SHARP + (1.0 - SHARP) * abs(s)); }   // en terug
vec3 eyeRay(vec2 at, vec2 res) { return vec3(spread(at / res * 2.0 - 1.0) * uEye.xy + uEye.zw, 1.0); }
#undef PIXEL
#undef FAR_AWAY
#undef ALPHA
#define PIXEL (2.0 * uTan / uRes.y * gGrow)
#define FAR_AWAY(x) gFar = x
#define ALPHA gFar
#endif
`;
export const forVR = (src) => src.replace('\n', '\n#define VR\n');

// ------------------------------------------------------------------ zwart gat
export const HOLE = HEAD + `
uniform vec2 uRes;
uniform vec3 uCam;
uniform mat3 uView;      // kolommen: rechts, omhoog, vooruit
uniform vec2 uShift;     // schuift het beeld opzij zonder het perspectief te draaien
uniform float uTan;      // tangens van de halve beeldhoek (verticaal)
uniform float uTime;
uniform float uFade;
uniform float uDisk;     // helderheid van de schijf; dichtbij knijpt de camera het licht af
uniform float uStars;    // 0 op het beginscherm: alleen het gat, verder zwart
uniform vec2 uJitter;
uniform int uSteps;
uniform sampler2D uNoise;

const float TAU = 6.2831853;
const float R_IN = 2.9;
const float R_OUT = 11.5;
float gPix;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 starLayer(vec3 d, float scale, float density, float size) {
  vec3 p = d * scale;
  vec3 id = floor(p);
  float h = hash(id);
  if (h > density) return vec3(0.0);
  vec3 c = id + 0.3 + 0.4 * vec3(hash(id + 11.0), hash(id + 23.0), hash(id + 37.0));
  float dist = length(cross(d, c));
  float mag = pow(hash(id + 51.0), 7.0);
  float w = max(size * (0.6 + mag), gPix * scale * 0.9);
  float b = exp(-dist * dist / (w * w)) * (0.10 + 3.0 * mag) * min(1.0, size * size * 2.5 / (w * w) + 0.25);
#ifdef VR
  b *= clamp(size * size * 1.6 / (w * w), 0.05, 0.6);                                  // de beeldhoek is groter, dus anders wordt het een sneeuwstorm
#endif
  vec3 tint = mix(vec3(1.0, 0.78, 0.56), vec3(0.72, 0.84, 1.0), hash(id + 71.0));
  return tint * b;
}

vec3 sky(vec3 d) {
  vec3 col = starLayer(d, 24.0, 0.07, 0.022) + starLayer(d.yzx, 61.0, 0.07, 0.040) * 0.8 + starLayer(d.zxy, 120.0, 0.09, 0.060) * 0.45;
  // een vage band van stof, schuin over de hemel
  vec3 n = normalize(vec3(0.42, 0.86, -0.28));
  float lat = dot(d, n);
  vec2 uv = vec2(atan(d.z, d.x) / TAU, lat * 0.5);
  float a = textureLod(uNoise, uv * vec2(2.0, 1.6), 0.0).r;
  float b = textureLod(uNoise, uv * vec2(5.0, 4.0) + 0.37, 0.0).g;
  float band = exp(-lat * lat * 9.0) * smoothstep(0.28, 0.85, a * 0.7 + b * 0.4);
  col += band * mix(vec3(0.010, 0.012, 0.022), vec3(0.034, 0.021, 0.014), b * b);
  return col;
}

// Kleur en dekking van de schijf op een punt in het vlak y = 0.
vec4 disk(vec3 p, vec3 v, float lod) {
  float r = length(p.xz);
  if (r < R_IN || r > R_OUT) return vec4(0.0);
  float phi = atan(p.z, p.x) / TAU;
  float omega = 1.9 / pow(r, 1.5);           // binnen draait sneller dan buiten
  float x = (r - R_IN) / (R_OUT - R_IN);

  // Twee lagen die om de beurt opnieuw beginnen, zodat de slierten nooit oprollen.
  float n = 0.0, fine = 0.0;
  for (int i = 0; i < 2; i++) {
    float T = uTime / 26.0 + float(i) * 0.5;
    float f = fract(T);
    float w = 1.0 - abs(2.0 * f - 1.0);
    float ph = phi - omega * (f - 0.5) * 26.0 / TAU + floor(T) * 0.37 + float(i) * 0.21;
    float a = textureLod(uNoise, vec2(r * 0.21, ph * 2.0), lod).r;
    float b = textureLod(uNoise, vec2(r * 0.83 + a * 0.10, ph * 3.0), lod + 1.0).g;
    float c = textureLod(uNoise, vec2(r * 2.30, ph * 5.0), lod + 2.0).b;
    n += w * (a * 0.55 + b * 0.45);
    fine += w * c;
  }
  float streak = smoothstep(0.22, 0.78, n * 0.72 + fine * 0.34);

  float inner = smoothstep(0.0, 0.05, x);
  float outer = 1.0 - smoothstep(0.42, 1.0, x + (0.5 - n) * 0.35);
  float heat = pow(R_IN / r, 1.55);

  // Snelheid van het gas: de kant die naar je toe draait is iets helderder, maar minder dan in het echt.
  vec3 dir = normalize(vec3(-p.z, 0.0, p.x));
  float beam = 1.0 + 0.42 * dot(dir, -normalize(v)) * sqrt(0.5 / max(r - 1.0, 0.5)) * 1.6;

  vec3 col = mix(vec3(1.0, 0.30, 0.075), vec3(1.0, 0.66, 0.34), smoothstep(0.10, 0.55, heat));
  col = mix(col, vec3(1.0, 0.90, 0.76), smoothstep(0.52, 1.0, heat + streak * 0.12));
  float glow = (0.10 + 1.25 * streak) * heat * 3.0 * beam * beam;
  float alpha = inner * outer * mix(0.30, 0.97, streak);
  return vec4(col * glow * alpha, alpha);
}

void main() {
#ifdef VR
  vec3 v = normalize(uView * eyeRay(gl_FragCoord.xy + uJitter, uRes));
#else
  vec2 ndc = ((gl_FragCoord.xy + uJitter) * 2.0 - uRes) / uRes.y;
  vec3 v = normalize(uView * vec3((ndc + uShift) * uTan, 1.0));
#endif
  vec3 p = uCam;
  gPix = PIXEL;

  vec3 col = vec3(0.0);
  float T = 1.0;                            // hoeveel licht er nog door mag
  float travelled = 0.0;
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);
  bool escaped = false;
  if (uStars <= 0.0 && h2 > 170.0) { outColor = vec4(0.0, 0.0, 0.0, 1.0); return; }   // ver naast de schijf valt er zonder sterren niets te zien

#ifdef VR
  float away = length(p);
  if (away > 13.0 && (h2 > 180.0 || dot(p, v) > 0.0)) {                                // ver langs het gat: de afbuiging in één keer uitrekenen
    vec3 side = p - v * dot(p, v);
    float b = length(side);
    outColor = vec4(sky(normalize(v - side / b * (1.0 - dot(p, v) / away) / b)) * uStars * uFade, ALPHA);
    return;
  }
#endif

  // Een klein beetje ruis op de eerste stap haalt de ringen uit het beeld.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

  for (int s = 0; s < uSteps; s++) {
    float r = length(p);
    if (r < 1.0) break;
    float dt = clamp((r - 0.75) * 0.13, 0.03, 3.2);
    if (r < 5.0) dt = min(dt, 0.09 * r);
    if (s == 0) dt *= 0.5 + 0.5 * jitter;

    // Leapfrog: licht buigt af met -1,5 h² r / r⁵.
    vec3 a0 = -1.5 * h2 * p / (r * r * r * r * r);
    vec3 vh = v + a0 * dt * 0.5;
    vec3 np = p + vh * dt;
    float nr = length(np);
    vec3 nv = vh - 1.5 * h2 * np / (nr * nr * nr * nr * nr) * dt * 0.5;

    vec3 seg = np - p;
    float len = length(seg);
    vec3 sd = seg / len;

    // Het punt waar de lichtstraal door de schijf gaat.
    float tDisk = 1e9;
    if (p.y * np.y < 0.0) {
      float k = p.y / (p.y - np.y);
      float rr = length((p + seg * k).xz);
      if (rr > R_IN && rr < R_OUT) tDisk = k * len;
    }

    if (tDisk < 1e8) {
      float lod = clamp(log2(gPix * (travelled + tDisk) * 60.0), 0.0, 4.0);
      vec4 dcol = disk(p + sd * tDisk, sd, lod);
      col += T * dcol.rgb * uDisk * mix(vec3(1.05, 0.72, 0.44), vec3(1.0), smoothstep(0.2, 0.9, uDisk));
      T *= 1.0 - dcol.a;
    }

    p = np; v = nv; travelled += len;
    if (T < 0.01) break;
    if (nr > 34.0 && dot(p, v) > 0.0) { escaped = true; break; }
  }
  if (!escaped && length(p) > 2.0) escaped = true;
  if (escaped && uStars > 0.0) col += T * sky(normalize(v)) * uStars;
  outColor = vec4(min(col, vec3(12.0)) * uFade, ALPHA);
}`;

// ------------------------------------------------------------------ achter de horizon: de tesseract
// Een eindeloos rooster van boekenkasten: blokken van 4,4 breed die zich elke 8 eenheden herhalen.
// Het licht komt van achter de boeken, uit de kamers aan de andere kant.
export const TESSERACT = HEAD + `
#define COUNT ${BOOKS}
#define SPINES ${SPINES}
#define CELLS ${NEURONS.length}
precision highp sampler2DArray;
uniform vec2 uRes;
uniform mat3 uView;
uniform vec3 uCam;
uniform vec2 uShift;
uniform float uTan;
uniform float uTime;
uniform float uFade;
uniform vec2 uJitter;
uniform int uSteps;
uniform sampler2D uNoise;
uniform sampler2DArray uArt;   // de omslagen, en daarna lagen met steeds SPINES ruggen naast elkaar
uniform vec3 uBook[COUNT];     // plek van elk projectboek
uniform mat3 uBookAxes[COUNT]; // kolommen: breedte, hoogte, dikte
uniform vec4 uSlot[COUNT];     // xyz = de plek in de kast, w = hoeveel licht er achter het boek vandaan komt
uniform vec3 uTint[COUNT];
uniform vec4 uGap;             // de kast met het brein erachter: xyz = het midden, w = hoe ver de boeken opzij zijn om je door te laten
uniform float uBehind;         // 1 zodra je door het gat heen bent
uniform vec2 uLeaf;            // welk boek opengaat en hoe ver de kaft open is (in radialen)
uniform sampler2D uPortal;     // de wereld in dat boek, al getekend vanuit dezelfde camera
uniform vec3 uBrainEye;        // van waar je het brein ziet, en de kijkrichting daarbij
uniform mat3 uBrainView;
uniform float uZoom;           // 1 = precies het beeld van de demo, groter = uitvergroot tot achter de hele kast
uniform sampler2D uLive;       // het echte brein, live getekend door de demo
uniform vec4 uLiveMix;         // x = zichtbaar, y = halve beeldhoek, z = beeldverhouding, w = helderheid
uniform sampler2DArray uMat;   // leer, linnen en hout: rg = normaal, b = hoogte, a = hoe open (zie MATERIAL in art.js)
uniform float uRelief;         // 1 = boeken met textuur en reliëf, 0 = vlak (sneller)
uniform vec4 uFilm;            // het vlies voor het brein: x = sterkte (0 = uit), y = aangewezen, z = hoe ver opengescheurd, w = seconden sinds de laatste rimpel
uniform vec2 uPoke;            // waar die rimpel begon, gemeten vanaf het midden van de kast
uniform vec4 uCell[CELLS];     // plek en grootte van elk neuron
uniform vec4 uCellInk[CELLS];  // kleur, en w = het neuron waar het aan vastzit

const float PERIOD = 8.0;
const vec3 OFFSET = vec3(4.0, 0.0, 0.0);   // zo loopt de gang langs x = 0
const float H = 2.2;
const float ROW = 0.88;
const vec3 BOOK = vec3(0.28, 0.40, 0.07);
const float SLOT = 0.076;                  // halve breedte van de lege plek achter een projectboek
const vec3 LAMP = vec3(1.0, 0.60, 0.27);

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1130, 0.0973) + 0.137);
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float gKey;        // welk kastvlak we bekijken
vec3 gSlot;        // de plek van een projectboek in dit vlak: plek, rij, licht (-1 = geen)
bool gOpen = false;   // je kijkt tussen de boeken door naar het brein
float gDeep = 0.0; // hoe ver de straal nog doorliep, de kast in
vec2 gGap;         // is dit de kast met het brein? plek en doorgang (y = -1: nee)
vec4 gSpine;       // waar op de rug van het boek: dwars (0-1), breedte, hoogte, en de hoogte van het hele boek
vec2 gMajor, gMinor;   // hoe groot een beeldpunt hier op het vlak is: in de lengte en dwars daarop
vec2 gTilt;        // hoe scheef het oppervlak staat: opzij en omhoog
vec2 gGloss;       // glans: sterkte en scherpte

// Hoe groot is een beeldpunt op een vlak dat je schuin ziet? along = kijkrichting langs het vlak.
void footprint(vec2 along, float size, float into) {
  vec2 a = normalize(along + vec2(1e-5, 0.0));
  gMajor = a * size / into; gMinor = vec2(-a.y, a.x) * size;
}
// Materiaal op plek p. Ver weg pakt de videokaart vanzelf een kleinere, vlakkere versie, dus er flikkert niets.
vec4 stuff(vec2 p, float layer, float k, vec2 shift) {
  if (uRelief < 0.5) return vec4(0.0, 0.0, 0.5, 0.75);
  vec4 m = textureGrad(uMat, vec3(p * k + shift, layer), gMajor * k, gMinor * k);
  return vec4(m.xy * 2.0 - 1.0, m.zw);
}

// Hoe diep ligt het oppervlak hier achter de voorkant van de kast? y = soort: 0 hout, 1 boek, 2 open tot de kamer erachter, 4 de doorgang.
vec3 shelf(vec2 p) {
  if (abs(p.x) > H - 0.07 || abs(abs(p.x) - 0.73) < 0.028) return vec3(0.0, 0.0, 0.0);
  float rb = (p.y + H) / ROW;
  float row = floor(rb), fy = fract(rb) * ROW;
  if (fy < 0.045 || p.y > H - 0.045) return vec3(0.008, 0.0, 0.0);
  bool beside = gSlot.z >= 0.0 && row == gSlot.y;
  if (beside && abs(p.x - gSlot.x) < SLOT) return vec3(0.34, 2.0, 0.0);
  if (gGap.y > 0.0 && row == 2.0 && abs(p.x - gGap.x) < 0.70) {
    // pas als je erdoorheen vliegt, schuiven de boeken in het midden opzij
    float u = p.x - gGap.x;
    if (abs(u) < gGap.y) return vec3(9.0, 4.0, 0.0);
    p.x -= sign(u) * gGap.y;
  }
  float c = p.x / 0.112;
  float id = floor(c);
  float pair = floor(id * 0.5);
  float w = 0.112, x0 = id * 0.112;
  if (hash(vec3(pair, row + 71.0, gKey)) > 0.62) { w = 0.224; id = pair + 500.0; x0 = pair * 0.224; }
  if (beside) {                            // een buurboek houdt op waar het projectboek begint; blijft er te weinig over, dan staat er niets
    float l = gSlot.x - SLOT, r = gSlot.x + SLOT, x1 = x0 + w;
    if (p.x < l) x1 = min(x1, l); else x0 = max(x0, r);
    w = x1 - x0;
    if (w < 0.05) return vec3(0.34, 2.0, 0.0);
  }
  float h1 = hash(vec3(id, row, gKey));
  float h2 = hash(vec3(id, row + 31.0, gKey));
  if (h1 > 0.90) return vec3(0.34, 2.0, 0.0);
  float edge = min(p.x - x0, x0 + w - p.x);
  if (edge < 0.004 + 0.007 * h2) return vec3(0.34, 2.0, 0.0);
  if (fy > 0.60 + 0.22 * h2) return vec3(0.34, 2.0, 0.0);
  gSpine = vec4((p.x - x0) / w, w, fy, 0.60 + 0.22 * h2);
  float round_ = 0.010 * smoothstep(0.03, 0.0, edge);
  return vec3(0.015 + 0.075 * fract(h1 * 7.31) + round_, 1.0, h1 * 1.11);
}

// Titel in goudopdruk: q = afstand tot het midden van de rug en tot de onderkant van de titel. Letters lopen van boven naar beneden.
float title(vec2 q, float lines, float h) {
  vec2 g = vec2(q.x / 0.040 + lines * 0.5, q.y / 0.017);
  float line = floor(g.x);
  if (line < 0.0 || line >= lines) return 0.0;
  g.x = fract(g.x);
  float k = hash(vec3(floor(g.y), line + 3.0, h * 61.0));
  float stroke = step(0.2, fract(g.y)) * step(0.24, g.x) * step(g.x, 0.76);
  vec2 c = vec2((g.x - 0.24) / 0.52, (fract(g.y) - 0.2) / 0.8);
  float glyph = k < 0.16 ? 0.0 : max(step(abs(c.x - 0.5), 0.5) * step(abs(c.y - (k < 0.55 ? 0.16 : 0.84)), 0.17),
    step(abs(c.x - (fract(k * 7.0) < 0.5 ? 0.14 : 0.86)), 0.15) + step(abs(c.x - 0.5), 0.12) * step(0.5, fract(k * 13.0)));
  return stroke * clamp(glyph, 0.0, 1.0);
}

// Kleur, scheefstand en glans van een gewoon boek. face: 0 = de rug, 1 = de zijkant, 2 = de bovenkant; s = plek op dat vlak.
vec3 spine(float h, vec2 p, vec2 s, int face, float foot) {
  vec3 a = mix(vec3(0.20, 0.075, 0.035), vec3(0.34, 0.24, 0.14), fract(h * 5.3));
  vec3 b = mix(vec3(0.05, 0.06, 0.07), vec3(0.24, 0.045, 0.03), fract(h * 9.7));
  vec3 c = mix(a, b, step(0.55, fract(h * 17.1)));
  float fy = fract((p.y + H) / ROW);
  float band = step(abs(fy - 0.18 - 0.1 * h), 0.012) + step(abs(fy - 0.58), 0.008) * step(0.4, fract(h * 23.0));
  c += band * vec3(0.30, 0.19, 0.08);

  bool hide = fract(h * 17.1) < 0.55 ? fract(h * 41.0) < 0.78 : fract(h * 41.0) < 0.40;    // bruine boeken zijn meestal leer, donkere en rode meestal linnen
  vec2 shift = vec2(fract(h * 71.3), fract(h * 113.7));
  float size = hide ? mix(1.5, 2.9, fract(h * 53.0)) : mix(1.7, 2.7, fract(h * 53.0));
  vec4 m = stuff(s, hide ? 0.0 : 1.0, size, shift);
  gTilt = m.xy * (hide ? 0.85 : 0.60);
  gGloss = hide ? vec2(0.55 * mix(0.6, 1.3, m.z), 16.0) : vec2(0.10, 7.0);
  c *= mix(1.0, (hide ? 0.45 + 0.75 * m.w : 0.66 + 0.46 * m.w) * (0.80 + 0.40 * m.z), uRelief);
  if (face == 2) {                               // van boven: de bladzijden tussen de twee kaften
    float page = step(abs(gSpine.x - 0.5), 0.5 - 0.010 / gSpine.y) * step(0.012, s.y);
    gTilt *= 1.0 - page; gGloss *= 1.0 - 0.8 * page;
    return mix(c, vec3(0.34, 0.26, 0.15) * (0.8 + 0.2 * sin(s.x * 900.0) * (1.0 - smoothstep(0.0006, 0.002, foot))), page);
  }
  if (face == 1) { gGloss *= 0.6; return c; }

  // Van dichtbij: een bolle rug, linnen, ribbels en een titel in goudopdruk. Verder weg vervaagt dat tot het gemiddelde.
  float u = gSpine.x, near = 1.0 - smoothstep(0.0015, 0.006, foot);
  float bulge = sqrt(max(1.0 - pow(abs(2.0 * u - 1.0), 2.6), 0.0));
  c *= 0.66 + 0.42 * bulge;
  float x = 2.0 * u - 1.0;
  gTilt.x += x * (0.35 + 0.95 * x * x);          // de bolling zit ook echt in de normaal
  float gold = clamp(band, 0.0, 1.0);
  if (near > 0.0) {
    c *= 1.0 + near * 0.35 * (textureLod(uNoise, p * vec2(5.0, 2.2) + h, 0.0).b - 0.5);
    float rib = fy - 0.12;                       // verdikte banden over de rug
    if (abs(fy - 0.30) < abs(rib)) rib = fy - 0.30;
    if (abs(fy - 0.70) < abs(rib)) rib = fy - 0.70;
    float r = rib / 0.011;
    gTilt.y += near * 1.9 * r * exp(-r * r);
    c *= 1.0 - near * 0.38 * exp(-(abs(r) - 1.9) * (abs(r) - 1.9) * 2.5);
    float tall = 0.34 + 0.22 * fract(h * 31.0), fine = near * (1.0 - smoothstep(0.002, 0.005, foot));
    if (fine > 0.0 && fy > 0.34 && fy < 0.34 + tall * 0.55) {
      vec2 q = vec2((u - 0.5) * gSpine.y, (fy - 0.34) * ROW);
      float lines = gSpine.y > 0.15 ? 2.0 : 1.0, on = title(q, lines, h);
      if (uRelief > 0.5) {                       // in de rug gedrukt: aan de randen loopt het schuin naar beneden
        float e = max(foot * 0.6, 0.0012);
        gTilt += fine * 0.7 * vec2(title(q + vec2(e, 0.0), lines, h) - title(q - vec2(e, 0.0), lines, h), title(q + vec2(0.0, e), lines, h) - title(q - vec2(0.0, e), lines, h));
      }
      c = mix(c, vec3(0.62, 0.42, 0.18), fine * on * 0.85);
      gold = max(gold, fine * on);
    }
  }
  gGloss = mix(gGloss, vec2(2.2, 26.0), gold);
  return c;
}

// Het brein zolang het echte nog laadt, op dezelfde plekken. Elk neuron en elke verbinding is een gloed langs de lichtstraal.
vec3 cellsAlong(vec3 o, vec3 d) {
  vec3 col = mix(vec3(0.0006, 0.0014, 0.0045), vec3(0.002, 0.006, 0.016), 0.5 + 0.5 * d.y);
  for (int l = 0; l < 3; l++) {                       // losse lichtpuntjes op drie dieptes
    float far = 3.0 + float(l) * 3.5;
    vec3 q = (o + d * far) * (2.6 - float(l) * 0.5);
    vec3 id = floor(q);
    float h = hash(id + 7.0 * float(l));
    if (h < 0.20) {
      vec3 c = fract(q) - 0.25 - 0.5 * vec3(hash(id + 1.3), hash(id + 2.7), hash(id + 5.1));
      c -= d * dot(c, d);
      col += mix(vec3(0.20, 0.50, 1.0), vec3(1.0, 0.50, 0.22), step(0.14, h)) * 0.10 * exp(-dot(c, c) * 420.0) * (0.6 + 0.4 * sin(uTime * 1.3 + h * 90.0));
    }
  }
  for (int i = 0; i < CELLS; i++) {
    vec3 a = uCell[i].xyz - o;
    float r = uCell[i].w;
    float t = max(dot(a, d), 0.0);
    vec3 off = a - d * t;
    float wob = 1.0 + 0.16 * sin(off.y * 34.0 + float(i) * 2.1) * sin(off.z * 29.0 + float(i)) ;
    float x = length(off) / (r * wob);
    float body = 0.55 * smoothstep(1.08, 0.86, x) * (0.12 + 0.88 * pow(min(x, 1.0), 4.0));   // vlies: helder aan de rand
#ifdef VR
    if (x < 13.0)                                  // verder weg is de gloed niet te zien
#endif
    col += uCellInk[i].rgb * (body + 0.16 / (1.0 + x * x * 1.1) * exp(-x * 0.34) + 0.9 * exp(-x * x * 26.0));
    int j = int(uCellInk[i].w);
    if (i == 0) continue;
    // kortste afstand tussen de lichtstraal en de verbinding
    vec3 b = uCell[j].xyz - uCell[i].xyz, w0 = -a;
#ifdef VR
    vec3 mid = a + b * 0.5;                        // hier komt deze verbinding niet in de buurt
    mid -= d * max(dot(mid, d), 0.0);
    if (dot(mid, mid) > dot(b, b) * 0.36 + r * r * 2.0) continue;
#endif
    float bb = dot(b, b), bd = dot(b, d), s = clamp((dot(w0, b) - dot(w0, d) * bd) / max(bb - bd * bd, 1e-5), 0.0, 1.0);
    vec3 p = a + b * s;
    p += normalize(cross(b, vec3(0.3, 1.0, 0.2))) * sin(s * 6.2832) * 0.035 * sqrt(bb);     // licht gebogen
    float e = length(p - d * max(dot(p, d), 0.0)), w = r * 0.13;
    float run = exp(-pow(abs(fract(s + uTime * (0.10 + 0.02 * float(i % 5)) + float(i) * 0.37) - 0.5) * 22.0, 2.0));
    col += uCellInk[i].rgb * (0.30 * w * w / (e * e + w * w) + run * 0.55 * exp(-e * e / (r * r * 0.08)));
  }
  return col;
}

// Het vlies tussen de boeken en het brein: gespannen tussen de planken, met zachte golven. Het buigt je blik een beetje af (bend)
// en glanst zelf (sheen). Voorbij het vlies en waar het gescheurd is, gebeurt er niets.
void membrane(vec3 v, out vec2 bend, out vec3 sheen) {
  bend = vec2(0.0); sheen = vec3(0.0);
  float s = sign(uGap.x), t = (uGap.x + s * 0.04 - uCam.x) / v.x;
  if (t <= 0.0) return;
  vec2 p = (uCam + v * t).zy - vec2(uGap.z, 0.0);
  float r = length(p), whole = 1.0, edge = 0.0;
  if (uFilm.z > 0.0) {                           // een rafelige scheur die vanuit het midden opengaat
    vec2 a = p / max(r, 1e-3);
    float rag = 0.95 * (textureLod(uNoise, a * 0.07 + 0.3, 0.0).r - 0.5) + 0.55 * (textureLod(uNoise, a * 0.19 + r * 0.02, 0.0).g - 0.5);
    float d = r - uFilm.z * (1.0 + rag);
    whole = smoothstep(0.0, 0.012, d);
    if (whole <= 0.0) return;
    edge = exp(-d * 16.0) * smoothstep(0.0, 0.08, uFilm.z);
  }
  // aan de planken en staanders zit het vast, daar golft het niet
  float fy = fract((p.y + H) / ROW) * ROW, wx = min(abs(abs(p.x) - 0.73), abs(abs(p.x) - H));
  float rim = min(min(abs(fy - 0.022), ROW - fy), wx), loose = smoothstep(0.0, 0.20, rim);
  // helling van het vlies: een paar lange golven, met rimpels vanaf de plek die je aanraakt
  float T = uTime;
  vec2 g = vec2(0.9, 0.4) * cos(dot(p, vec2(5.1, 2.3)) + T * 0.70) + vec2(-0.5, 0.8) * cos(dot(p, vec2(-3.7, 6.1)) - T * 0.55 + 1.0)
    + 0.6 * vec2(0.3, -0.9) * cos(dot(p, vec2(3.1, -9.7)) + T * 0.90 + 2.0) + 0.5 * vec2(0.8, 0.6) * cos(dot(p, vec2(12.3, 8.9)) - T * 1.10);
  g *= 0.050 * (1.0 + 0.9 * uFilm.y);
  vec2 from = p - uPoke;
  float far = length(from), wave = far - uFilm.w * 1.15;
  float ring = exp(-wave * wave * 9.0) * exp(-uFilm.w * 0.85) * smoothstep(0.0, 0.12, uFilm.w);
  g += from / max(far, 0.02) * cos(wave * 24.0) * ring * 0.34;
  g = g * loose + p / max(r, 0.05) * edge * (0.55 + 0.35 * sin(r * 40.0 - T * 6.0));
  g *= uFilm.x;
  bend = g * 0.055 * whole;

  vec3 n = normalize(vec3(-s, g.y, g.x));        // wijst naar jou toe
  float facing = clamp(abs(dot(v, n)), 0.0, 1.0), fres = pow(1.0 - facing, 3.0);
  // dikte van het vlies: loopt langzaam rond en zakt naar onderen uit; daar komen de kleuren van
  vec3 a = textureLod(uNoise, p * 0.085 + vec2(T * 0.004, -T * 0.007) + g * 0.05, 0.0).rgb;
  vec3 b = textureLod(uNoise, p * vec2(0.23, 0.19) + a.xy * 0.22 + vec2(-T * 0.006, T * 0.005), 0.0).rgb;
  float thick = 2.4 * a.r + 0.9 * b.g + 0.35 * p.y + 1.3 * fres + 1.2 * dot(g, vec2(1.0, 0.7));
  vec3 hue = 0.5 + 0.5 * cos(6.2831853 * (thick * vec3(1.0, 1.17, 1.36) + vec3(0.0, 0.33, 0.60)));
  hue = mix(hue, vec3(0.30, 0.52, 0.80), 0.35);  // niet te bont: een koele zweem
  float web = abs(fract(thick * 1.6 + b.b * 0.8) - 0.5), thread = smoothstep(0.045, 0.0, web) * smoothstep(0.30, 0.65, b.r);   // fijne lichtlijnen
  vec3 lamp = normalize(vec3(-s * 1.9, 1.35, sin(T * 0.11) * 0.8) - vec3(0.0, p.y, p.x));     // een lamp aan de overkant van de gang
  float glint = pow(max(dot(n, normalize(lamp - v)), 0.0), 220.0);
  vec3 back = reflect(v, n);                     // de verlichte planken aan de overkant spiegelen erin, golvend door het vlies
  float rows = pow(0.5 + 0.5 * cos(back.y / max(abs(back.x), 0.2) * 9.5 + p.y * 3.0), 10.0) * (0.35 + 0.65 * b.g) * smoothstep(0.25, 0.75, a.b + 0.25 * sin(back.z * 5.0));
  sheen = hue * hue * (0.026 + 0.30 * fres + 0.018 * uFilm.y) + vec3(0.55, 0.80, 1.0) * thread * (0.10 + 0.06 * uFilm.y) + LAMP * (glint * 0.6 + rows * (0.12 + 0.5 * fres))
    + mix(vec3(0.6, 0.85, 1.0), hue, 0.4) * (ring * (0.5 + 0.5 * cos(wave * 24.0)) * 0.16 + exp(-rim * 70.0) * 0.05 + edge * 0.45);
  sheen *= uFilm.x * whole;
}

// Het livebeeld scherp uitvergroten: een kromme door 4 × 4 punten (Catmull-Rom) in 5 metingen, in plaats van een rechte lijn door 2 × 2.
vec3 liveAt(vec2 uv) {
  vec2 size = vec2(textureSize(uLive, 0)), p = uv * size, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w3 = f * f * (-0.5 + 0.5 * f), w2 = 1.0 - w0 - w1 - w3, w12 = w1 + w2;
  vec2 a = (c - 1.0) / size, m = (c + w2 / w12) / size, b = (c + 2.0) / size;
  vec4 s = vec4(texture(uLive, m).rgb, 1.0) * w12.x * w12.y;
  s += vec4(texture(uLive, vec2(m.x, a.y)).rgb, 1.0) * w12.x * w0.y + vec4(texture(uLive, vec2(m.x, b.y)).rgb, 1.0) * w12.x * w3.y;
  s += vec4(texture(uLive, vec2(a.x, m.y)).rgb, 1.0) * w0.x * w12.y + vec4(texture(uLive, vec2(b.x, m.y)).rgb, 1.0) * w3.x * w12.y;
  return clamp(s.rgb / s.a, 0.0, 1.0);
}

// Achter de boeken: oneindig ver weg, dus het schuift achter de kast langs als je beweegt.
vec3 brain(vec3 v) {
#ifdef VR                                        // in de bril is het brein er echt: uBrainEye is de plek van je oog in het brein zelf
  vec2 bow = vec2(0.0);
  vec3 gleam = vec3(0.0);
  if (uFilm.x > 0.0 && uBehind < 0.5) membrane(v, bow, gleam);
  FAR_AWAY(6.0);
  return cellsAlong(uBrainEye, normalize(uBrainView * (v + abs(v.x) * vec3(0.0, bow.y, bow.x)))) * uLiveMix.w + gleam;
#endif
  float s = sign(uGap.x);
  vec3 a = vec3(s * v.z, v.y, max(s * v.x, 0.05));      // rechts, omhoog, de kast in
  vec2 bend = vec2(0.0);
  vec3 sheen = vec3(0.0);
  if (uFilm.x > 0.0) membrane(v, bend, sheen);
  vec2 q = (a.xy / a.z + bend * vec2(s, 1.0)) / uZoom;
  vec3 col = uLiveMix.x < 1.0 ? cellsAlong(uBrainEye, normalize(uBrainView * vec3(q, 1.0))) : vec3(0.0);
  if (uLiveMix.x > 0.0) {
    vec2 n = q / uLiveMix.y / vec2(uLiveMix.z, 1.0);
    vec3 y = min(pow(liveAt(clamp(n * 0.5 + 0.5, 0.0, 1.0)), vec3(2.2)), vec3(0.96));
    // de kleuren terugrekenen, want onze eigen belichting komt er straks nog overheen
    vec3 A = 2.43 * y - 2.51, B = 0.59 * y - 0.03, C = 0.14 * y;
    vec3 live = (-B - sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A) / 0.92;
    col = mix(col, live, uLiveMix.x);
  }
  return col * uLiveMix.w + sheen;
}

// Kleur van een kast waar de straal een vlak raakt.
vec3 bookcase(vec3 q, vec3 cell, vec3 v, float t) {
  vec3 aq = abs(q);
  vec3 n = vec3(0.0);
  vec2 uv, dir;
  float side;
  if (aq.x > aq.y && aq.x > aq.z) { side = sign(q.x); n.x = side; uv = q.zy; dir = v.zy; gKey = 1.0 + side; }
  else if (aq.z > aq.y) { side = sign(q.z); n.z = side; uv = q.xy; dir = v.xy; gKey = 5.0 + side; }
  else { side = sign(q.y); n.y = side; uv = q.xz; dir = v.xz; gKey = 9.0 + side; }
  gKey += dot(cell, vec3(13.0, 29.0, 47.0));
  float into = max(-dot(v, n), 0.02);

  gSlot = vec3(0.0, 0.0, -1.0);
  int which = 0;
  float nearest = 1e9;
  if (n.x != 0.0) for (int i = 0; i < COUNT; i++) {
    vec3 s = uSlot[i].xyz + OFFSET;
    vec3 sc = floor((s + PERIOD * 0.5) / PERIOD);
    vec2 at = s.zy - sc.zy * PERIOD;
    float away = distance(at, uv + dir / into * 0.12);
    if (all(equal(sc, cell)) && sign(s.x - sc.x * PERIOD) == n.x && away < nearest) { gSlot = vec3(at.x, floor((at.y + H) / ROW), uSlot[i].w); which = i; nearest = away; }
  }
  gGap = vec2(0.0, -1.0);
  {
    vec3 s = uGap.xyz + OFFSET, sc = floor((s + PERIOD * 0.5) / PERIOD);
    if (n.x != 0.0 && all(equal(sc, cell)) && sign(s.x - sc.x * PERIOD) == n.x) gGap = vec2(s.z - sc.z * PERIOD, uGap.w);
  }

  float wave = 0.5 + 0.5 * sin(dot(cell, vec3(1.7, 2.3, 0.9)) + uTime * 0.35 + uv.x * 0.6);
  float glow = 0.16 + 0.60 * wave * wave;

  float foot = PIXEL * t / into;
  vec2 step_ = dir / into;
  vec3 s = vec3(0.0);
  float d = 0.0, last = 0.0;
  vec2 p = uv;
#ifdef VR
  int N = uRelief > 0.5 ? 34 : 22;               // grover zoeken geeft trapjes langs de boeken, maar is sneller
#else
  const int N = 34;
#endif
  for (int i = 0; i <= N; i++) {
    d = 0.34 * float(i) / float(N);
    p = uv + step_ * d;
    s = shelf(p);
    if (d >= s.x) {                        // geraakt: zoek nauwkeuriger waar, anders krijgen de boeken trapjes
      float a = last, b = d;
      vec3 found = s;
      for (int j = 0; j < 5; j++) {
        float m = 0.5 * (a + b);
        vec3 sm = shelf(uv + step_ * m);
        if (m >= sm.x) { b = m; found = sm; } else a = m;
      }
      d = b; s = found; p = uv + step_ * d;
      break;
    }
    last = d;
  }
  gDeep = d / into;
  if (gGap.y >= 0.0 && (s.y > 3.5 || (s.y > 1.5 && s.y < 2.5))) { gOpen = true; return vec3(0.0); }   // deze kast heeft geen achterwand
  vec3 near = LAMP * 0.95 / (1.0 + 0.55 * t * t);
  float grain = textureLod(uNoise, p * vec2(0.9, 0.25), 0.0).r;
  vec3 col;
  if (s.y > 1.5) {                    // de kamer erachter: warm bovenin, donker onderin, met wat schaduwen
    float fy = fract((p.y + H) / ROW);
    float room = textureLod(uNoise, p * vec2(0.35, 0.22) + cell.yz * 0.13, 1.0).g;
    col = LAMP * glow * (0.25 + 1.5 * fy * fy) * (0.35 + 1.3 * room) * (0.6 + 1.0 * smoothstep(0.1, 0.34, d));
  }
  else {
    // Welk vlak raakte de straal: de voorkant, de zijkant of de boven- of onderkant? Dieper dan de voorkant = opzij erin.
    bool book = s.y > 0.5;
    int face = 0;
    if (d > s.x + 0.003) {
      if (book) {
        float du = (dir.x > 0.0 ? gSpine.x : 1.0 - gSpine.x) * gSpine.y / max(abs(step_.x), 1e-4);
        float dv = dir.y < 0.0 ? (gSpine.w - gSpine.z) / max(abs(step_.y), 1e-4) : 1e3;
        face = dv < du ? 2 : 1;
      } else face = abs(p.x) > H - 0.09 || abs(abs(p.x) - 0.73) < 0.030 ? 1 : 2;
    }
    vec3 V = vec3(-dir, into);                   // naar jou toe, gemeten langs het vlak: opzij, omhoog, naar voren
    vec3 T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 1.0, 0.0), N = vec3(0.0, 0.0, 1.0);
    vec2 on = p;
    if (face == 1) { N = vec3(-sign(dir.x), 0.0, 0.0); T = vec3(0.0, 0.0, -1.0); on = vec2(d, p.y); }
    else if (face == 2) { N = vec3(0.0, -sign(dir.y), 0.0); B = vec3(0.0, 0.0, -1.0); on = vec2(p.x, d); }
    float square = max(dot(V, N), 0.05);
    footprint(-vec2(dot(V, T), dot(V, B)), foot * into, square);
    vec3 alb;
    if (book) alb = spine(s.z, p, on, face, foot);
    else {                                       // hout: de nerf loopt met de plank mee
      bool post = abs(p.x) > H - 0.08 || abs(abs(p.x) - 0.73) < 0.030;
      if (post) { on = on.yx; gMajor = gMajor.yx; gMinor = gMinor.yx; }
      vec4 m = stuff(on, 2.0, 0.9, vec2(fract(gKey * 0.37), post ? floor(p.x * 1.4) * 0.31 : floor((p.y + H + 0.1) / ROW) * 0.23));
      gTilt = (post ? m.yx : m.xy) * 0.55;
      gGloss = vec2(0.30, 14.0);
      alb = vec3(0.15, 0.070, 0.032) * (0.6 + 0.8 * grain) * mix(1.0, (0.35 + 0.85 * m.w) * (0.55 + 0.80 * m.z), uRelief);
    }
    alb *= 0.7 + 0.6 * grain;
    N = normalize(N + T * gTilt.x + B * gTilt.y);
    vec3 L = normalize(V + vec3(0.10, 0.42, 0.0));                    // het licht zweeft vlak boven je
    float key = max(dot(N, L), 0.0), shine = pow(max(dot(N, normalize(L + V)), 0.0), gGloss.y) * gGloss.x;
    // licht dat door de kieren langs de boeken strijkt, vooral op wat schuin naar achteren of omhoog wijst
    float leak = book ? smoothstep(0.0, 0.09, s.x) * 0.30 : 0.22;
    float skim = clamp(1.0 - N.z, 0.0, 1.0) * (0.55 + 0.45 * N.y);
    vec3 lamp = LAMP * glow;
    vec3 behind = gGap.y >= 0.0 ? mix(LAMP, vec3(0.25, 0.60, 1.0), 0.85) * 0.30 * uLiveMix.w : lamp;     // achter deze kast schijnt het brein
    col = alb * (near * 2.4 * key + lamp * leak * 1.9 + behind * skim * (0.35 + 2.2 * d) + vec3(0.016, 0.012, 0.012));
    col += (near * key + behind * 0.5 * skim) * shine * mix(vec3(0.10), alb, clamp(gGloss.x - 0.9, 0.0, 1.0) * 0.9 + 0.1) * 2.4;
    if (gSlot.z >= 0.0) { vec2 o = (p - vec2(gSlot.x, (gSlot.y + 0.5) * ROW - H)) * vec2(1.0, 0.55); col += alb * uTint[which] * gSlot.z * 0.9 / (0.06 + dot(o, o) * 7.0) * 0.35; }
  }
  vec3 mean = LAMP * glow * 0.16 + vec3(0.012, 0.006, 0.003);
  col = mix(col, mean, smoothstep(0.03, 0.14, foot));
  if (n.y != 0.0) col *= 0.35;
  return col;
}

float box(vec3 q, float h) { vec3 d = abs(q) - h; return length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0); }

void main() {
#ifdef VR
  vec3 v = normalize(uView * eyeRay(gl_FragCoord.xy + uJitter, uRes));
#else
  vec2 ndc = ((gl_FragCoord.xy + uJitter) * 2.0 - uRes) / uRes.y;
  vec3 v = normalize(uView * vec3((ndc + uShift) * uTan, 1.0));
#endif
  float px = PIXEL;


  // De projectboeken: gewone blokken, dus in één keer uit te rekenen.
  float tb = 1e9;
  int hit = -1;
  vec3 hp = vec3(0.0), hn = vec3(0.0), hd = vec3(0.0);
  mat3 hm = mat3(1.0);                           // de assen van het geraakte blok
  for (int i = 0; i < COUNT; i++) {
    vec3 ro = (uCam - uBook[i]) * uBookAxes[i], rd = v * uBookAxes[i];
    vec3 inv = 1.0 / rd, a = -inv * ro, b = abs(inv) * BOOK;
    vec3 t1 = a - b, t2 = a + b;
    float tn = max(max(t1.x, t1.y), t1.z), tf = min(min(t2.x, t2.y), t2.z);
    if (tn < tf && tn > 0.0 && tn < tb) { tb = tn; hit = i; hd = rd; hm = uBookAxes[i]; hp = ro + rd * tn; hn = -sign(rd) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz); }
  }

  // De kaft van het boek dat opengaat: een dun blok dat om de rug draait.
  bool leaf = false;
  if (uLeaf.y > 0.0) {
    int k = int(uLeaf.x);
    float c = cos(uLeaf.y), s = sin(uLeaf.y);
    mat3 turn = mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
    vec3 ro = (((uCam - uBook[k]) * uBookAxes[k]) - vec3(-BOOK.x, 0.0, BOOK.z)) * turn - vec3(BOOK.x, 0.0, 0.007), rd = (v * uBookAxes[k]) * turn;
    vec3 inv = 1.0 / rd, a = -inv * ro, b = abs(inv) * vec3(BOOK.x, BOOK.y, 0.007);
    vec3 t1 = a - b, t2 = a + b;
    float tn = max(max(t1.x, t1.y), t1.z), tf = min(min(t2.x, t2.y), t2.z);
    if (tn < tf && tn > 0.0 && tn < tb) { tb = tn; hit = k; leaf = true; hd = rd; hm = uBookAxes[k] * turn; hp = ro + rd * tn; hn = -sign(rd) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz); }
  }

  float t = 0.02, haze = 0.0;
  vec3 col = vec3(0.0), q_ = vec3(0.0), cell_ = vec3(0.0);
  bool wall = false;
  int steps = uBehind > 0.5 ? 0 : min(uSteps, 96);
#ifdef VR
  const float LONG = 38.0;
#else
  const float LONG = 60.0;
#endif
  for (int i = 0; i < steps; i++) {
    vec3 p = uCam + v * t + OFFSET;
    vec3 cell = floor((p + PERIOD * 0.5) / PERIOD);
    vec3 q = p - cell * PERIOD;
    float d = box(q, H);
    if (d < 0.0008 * t + 0.0004) { q_ = q; cell_ = cell; wall = true; break; }

    // lichtdraden langs de randen van elk blok, met een golf die erdoorheen loopt
    vec3 e = abs(abs(q) - (H + 0.22));
    float w = min(length(e.xy), min(length(e.yz), length(e.xz)));
    float run = 0.5 + 0.5 * sin(dot(p, vec3(0.7, 0.9, 0.6)) - uTime * 1.6);
#ifdef VR
    float s = min(d, max(w * 0.85, 0.07 + t * 0.022));
#else
    float s = min(d, max(w * 0.8, 0.035 + t * 0.006));
#endif
    if (t < tb) haze += s * 0.0030 / (w * w + 0.0009 + px * px * t * t * 2.0) * (0.12 + run * run * run) * exp(-t * 0.10);
    t += s;
    if (t > LONG || t > tb) break;
  }
  FAR_AWAY(min(t, tb));
  if (wall) col = bookcase(q_, cell_, v, t);
  if (gOpen || uBehind > 0.5) col = brain(v);
  if (uBehind > 0.5) { outColor = vec4(min(col, vec3(8.0)) * uFade, ALPHA); return; }
  col *= exp(-t * 0.075);
  col += vec3(0.020, 0.010, 0.005) * (1.0 - exp(-t * 0.06));

  bool seen = hit >= 0 && tb < t + gDeep + 0.001;    // ook het deel dat nog in de kast steekt
  if (seen) {
    vec2 uv; float layer = float(hit);
    vec3 art;
    float lod = log2(max(0.75 * float(textureSize(uArt, 0).x) * px * tb / (BOOK.x * 2.0), 1.0));
    bool cloth = hn.x < -0.5 || abs(hn.z) > 0.5;                     // omslag of rug, dus geen bladzijden
    vec3 T = abs(hn.z) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0), B = vec3(0.0, 1.0, 0.0);
    vec2 at = vec2(dot(hp, T), hp.y), k_ = vec2(0.5 / BOOK.x, -0.5 / BOOK.y);
    vec3 a0 = vec3(0.5, 0.5, layer);
    if (hn.x < -0.5) { k_.x = 0.5 / BOOK.z / float(SPINES); a0 = vec3((float(hit % SPINES) + 0.5) / float(SPINES), 0.5, float(COUNT + hit / SPINES)); }
    else if (hn.z < -0.5) k_.x = -k_.x;          // ook achterop staat de omslag, zodat je hem van elke kant herkent
    if (cloth) art = textureLod(uArt, a0 + vec3(at * k_, 0.0), lod).rgb;
    else {                                       // de bladzijden
      float k = 0.5 + 0.5 * sin(hp.z * 900.0);
      art = vec3(0.93, 0.87, 0.75) * (0.82 + 0.18 * k);
      if (abs(hp.z) > BOOK.z - 0.008) art = pow(uTint[hit], vec3(0.4545));
    }
    bool pageSide = uLeaf.y > 0.0 && hit == int(uLeaf.x) && ((!leaf && hn.z > 0.5) || (leaf && hn.z < -0.5));
    if (pageSide) { art = vec3(0.95, 0.90, 0.80); cloth = false; }
    vec2 tilt = vec2(0.0);
    vec2 gloss = vec2(0.0, 8.0);
    float worn = 1.0;
    if (cloth) {                                 // linnen of leer, met de tekening er licht in gedrukt
      bool hide = hit % 2 == 1;
      footprint(vec2(dot(hd, T), hd.y), px * tb, max(abs(dot(hd, hn)), 0.05));
      vec4 m = stuff(at, hide ? 0.0 : 1.0, hide ? 2.3 : 2.1, vec2(layer * 0.37, layer * 0.61 + hn.z * 0.2));
      tilt = m.xy * (hide ? 0.60 : 0.62);
      worn = mix(1.0, (0.62 + 0.50 * m.w) * (0.88 + 0.24 * m.z), uRelief);
      gloss = hide ? vec2(0.50, 18.0) : vec2(0.16, 9.0);
      if (uRelief > 0.5) {
        float e = max(px * tb, 0.0016);
        vec3 W = vec3(0.3, 0.5, 0.2);
        float l0 = dot(art, W), lx = dot(textureLod(uArt, a0 + vec3((at + vec2(e, 0.0)) * k_, 0.0), lod).rgb, W), ly = dot(textureLod(uArt, a0 + vec3((at + vec2(0.0, e)) * k_, 0.0), lod).rgb, W);
        tilt += clamp(vec2(lx, ly) - l0, -0.6, 0.6) * 1.1 * clamp(0.0030 / (px * tb), 0.0, 1.0);
      }
      if (abs(hn.z) > 0.5) {                     // ronde randen, en de vouw waar de kaft scharniert
        vec2 rim = max(abs(at) - (BOOK.xy - 0.010), 0.0) / 0.010;
        tilt += sign(at) * rim * rim * 0.9;
        float fold = (at.x + BOOK.x * 0.86) / 0.011;
        tilt.x -= 0.8 * fold * exp(-fold * fold);
      } else { float r = at.x / BOOK.z; tilt.x += r * (0.30 + 0.70 * r * r); }
    }
    art = pow(art, vec3(2.2)) * worn;
    vec3 n = hm * normalize(hn + T * tilt.x + B * tilt.y);
    vec3 light = normalize(-v + vec3(0.0, 0.45, 0.0));
    float key = max(dot(n, light), 0.0);
    vec3 back = normalize(uSlot[hit].xyz - uBook[hit] + 1e-3);
    float warm = max(dot(n, back), 0.0);
    float out_ = clamp(uSlot[hit].w, 0.0, 1.0);
    col = art * (vec3(1.0, 0.93, 0.84) * key * mix(0.16, 0.95, out_) + LAMP * (0.10 + 1.6 * warm * out_));
    col += vec3(1.0, 0.86, 0.68) * pow(max(dot(n, normalize(light - v)), 0.0), gloss.y) * gloss.x * key * mix(0.05, 0.11, out_);
    vec2 rim = abs(hp.xy) / BOOK.xy;
    if (hn.z > 0.5) { col *= 1.0 - 0.35 * smoothstep(0.045, 0.0, abs(hp.x + BOOK.x * 0.86)) ; col += LAMP * 0.10 * smoothstep(0.985, 1.0, max(rim.x, rim.y)); }
  }
  if (seen && uLeaf.y > 0.0 && hit == int(uLeaf.x)) {
    float lit = smoothstep(0.0, 1.2, uLeaf.y);
    vec3 world = texture(uPortal, gl_FragCoord.xy / uRes).rgb;
    if (!leaf && hn.z > 0.5) {               // de bladzijde is een raam naar binnen
      vec2 e = 1.0 - abs(hp.xy) / BOOK.xy;
      float inPage = smoothstep(0.020, 0.032, min(e.x, e.y * 1.4));
      col = mix(col * 0.8 + uTint[hit] * lit * 0.6, world, inPage * lit);
      haze *= 1.0 - inPage * lit;
    } else if (leaf && hn.z < -0.5) col = col * 0.55 + (uTint[hit] * 0.8 + 0.05) * lit * smoothstep(BOOK.x, -BOOK.x, hp.x) * 1.6;
  }
  col += vec3(1.0, 0.70, 0.40) * haze * 0.75;
  outColor = vec4(min(col, vec3(8.0)) * uFade, ALPHA);
}`;

// ------------------------------------------------------------------ in een boek
// Een wereld per project. Je kijkt langs -z; achter de bladzijde (z > 0) is niets.
export const WORLD = HEAD + `
uniform vec2 uRes;
uniform vec3 uCam;
uniform mat3 uView;
uniform vec2 uShift;
uniform float uTan;
uniform float uTime;
uniform float uFade;
uniform vec2 uJitter;
uniform int uKind;             // 0 cijfers, 1 klok, 2 streepjescode, 3 kruiswoord, 4 canvas, 5 planning, 6 papier, 7 schermpjes, 8 videoband, 9 weekdagen
uniform vec3 uInk;
uniform vec3 uMark;
uniform float uLoud;           // 1 onderweg, lager als je leest: dan houdt de achtergrond zich rustig
uniform sampler2D uGlyphs;     // 8 × 8 tekens: 0-9 en A-Z

const float TAU = 6.2831853;
float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1130, 0.0973) + 0.137);
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float glyph(vec2 q, float n, float px) {     // q: 0-1 van linksonder; px: grootte van een beeldpunt in q
  if (q.x < 0.02 || q.y < 0.02 || q.x > 0.98 || q.y > 0.98) return 0.0;
  vec2 c = vec2(mod(n, 8.0), floor(n / 8.0));
  return textureLod(uGlyphs, (c + vec2(q.x, 1.0 - q.y)) / 8.0, clamp(log2(px * 128.0), 0.0, 5.0)).r;
}
vec3 party(float h) { return h < 0.55 ? vec3(0.75, 0.85, 1.0) : h < 0.70 ? vec3(1.0, 0.58, 0.05) : h < 0.80 ? vec3(1.0, 0.19, 0.24) : h < 0.90 ? vec3(0.08, 0.66, 0.36) : vec3(0.47, 0.33, 1.0); }

void main() {
#ifdef VR
  vec3 v = normalize(uView * eyeRay(gl_FragCoord.xy + uJitter, uRes)), o = uCam;
#else
  vec2 ndc = ((gl_FragCoord.xy + uJitter) * 2.0 - uRes) / uRes.y;
  vec3 v = normalize(uView * vec3((ndc + uShift) * uTan, 1.0)), o = uCam;
#endif
  float px = PIXEL, ahead = max(-v.z, 0.0);
  vec3 fog = uInk * (0.10 + 0.30 * pow(ahead, 6.0) + 0.75 * pow(ahead, 60.0)) + uMark * 0.10 * pow(ahead, 200.0);
  vec3 col = fog;
  FAR_AWAY(6.0);

  if (uKind == 0) {                          // een draaikolk van decimalen
    float T = 1.0;
    vec3 sum = vec3(0.0);
    float first = max(ceil(-o.z / 1.15), 1.0);
    if (v.z < -0.02) for (int i = 0; i < 26; i++) {
      float k = first + float(i), z = -k * 1.15, t = (z - o.z) / v.z;
      if (t < 0.25) continue;
      vec2 p = o.xy + v.xy * t;
      float r = length(p), ring = floor((r - 2.1) / 0.95);
      if (ring < 0.0 || ring > 5.0) continue;
      float mid = 2.1 + (ring + 0.5) * 0.95, n = floor(TAU * mid / 0.92);
      float a = atan(p.y, p.x) / TAU + k * 0.031 + uTime * (0.010 + 0.006 * ring) * (mod(ring, 2.0) < 0.5 ? 1.0 : -1.0);
      float id = floor(a * n), h = hash(vec3(mod(id, n), ring + 3.0, k));
      if (h > 0.46) continue;
      vec2 q = vec2(0.5 - (fract(a * n) - 0.5) * TAU * mid / n / 0.78, 0.5 + (r - mid) / 0.78);
      float g = glyph(q, floor(hash(vec3(id, k, ring)) * 10.0), px * t / 0.78);
      float near = smoothstep(0.25, 1.6, t), lit = exp(-t * 0.115);
      sum += T * g * near * lit * party(fract(h * 37.0)) * (0.55 + 0.9 * pow(0.5 + 0.5 * sin(uTime * 1.2 + h * 80.0), 6.0));
      T *= 1.0 - g * near * 0.85;
    }
    col = col * T + sum * 1.25;
  } else if (uKind == 1) {                   // een koker van wijzerplaten
    const float R = 3.7;
    float a = dot(v.xy, v.xy), b = dot(o.xy, v.xy), c = dot(o.xy, o.xy) - R * R;
    float t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-6);
    FAR_AWAY(t);
    vec3 p = o + v * t;
    float k = floor(p.z / 2.6), f = fract(p.z / 2.6), h = hash(vec3(k, 4.0, 9.0));
    float an = fract(atan(p.x, p.y) / TAU + h), w = px * t;
    float aa = w / 2.6 + 0.004;
    #define BAND(x, lo, hi) (smoothstep(lo - aa, lo + aa, x) * (1.0 - smoothstep(hi - aa, hi + aa, x)))
    float m = abs(fract(an * 60.0) - 0.5) * TAU * R / 60.0, M = abs(fract(an * 12.0) - 0.5) * TAU * R / 12.0;
    float tick = (1.0 - smoothstep(0.012, 0.012 + w * 1.5, m)) * BAND(f, 0.16, 0.24) + (1.0 - smoothstep(0.035, 0.035 + w * 1.5, M)) * BAND(f, 0.10, 0.24);
    float sweep = fract(uTime * (0.020 + 0.035 * h) * (h > 0.5 ? 1.0 : -1.0) + h * 7.0);
    float done = step(an, sweep), edge = exp(-abs(an - sweep) * 90.0);
    float dial = BAND(f, 0.34, 0.72);
    vec3 e = vec3(0.75, 0.86, 1.0) * tick * 1.1 + dial * mix(vec3(0.05, 0.14, 0.34), uMark * 0.62, done) + uMark * edge * dial * 1.8;
    e += vec3(0.3, 0.5, 0.9) * (BAND(f, 0.325, 0.332) + BAND(f, 0.728, 0.735)) * 0.8;
    col = mix(col, e, exp(-t * 0.105) * step(p.z, 0.0));
  } else if (uKind == 4 || uKind == 6) {     // losse vlakken om je heen: frames op een canvas (4) of bladen papier (6)
    float T = 1.0;
    vec3 sum = vec3(0.0);
    float first = max(ceil(-o.z / 1.5), 1.0);
    if (v.z < -0.02) for (int i = 0; i < 20; i++) {
      float k = first + float(i), t = (-k * 1.5 - o.z) / v.z;
      if (t < 0.25) continue;
      vec2 at = o.xy + v.xy * t;
      float w = px * t, aa = w + 0.004, lit = exp(-t * 0.10), near = smoothstep(0.3, 1.8, t);
      if (uKind == 4) {                        // de lijnen die van frame naar frame lopen, en het raster met stippen
        vec2 g = (fract(at / 0.8) - 0.5) * 0.8;
        sum += T * vec3(0.55, 0.45, 0.9) * (1.0 - smoothstep(0.018, 0.018 + aa, length(g))) * 0.22 * lit * near * step(2.0, length(at));
      }
      for (int j = 0; j < 3; j++) {
        float h = hash(vec3(k, float(j), 11.0)), a = (float(j) + 0.7 * h) * TAU / 3.0 + k * 2.399;
        vec2 mid = vec2(cos(a), sin(a)) * (3.5 + 1.5 * fract(h * 17.0)), half_ = uKind == 6 ? vec2(0.72, 1.02) : h < 0.35 ? vec2(0.42, 0.86) : vec2(1.05, 0.64);
        float turn = uKind == 6 ? (fract(h * 29.0) - 0.5) * 0.9 + 0.10 * sin(uTime * 0.3 + h * 20.0) : 0.0;
        mid += 0.08 * vec2(sin(uTime * 0.4 + h * 30.0), cos(uTime * 0.33 + h * 40.0));
        vec2 p = at - mid;
        p = vec2(p.x * cos(turn) + p.y * sin(turn), p.y * cos(turn) - p.x * sin(turn));
        vec2 d = abs(p) - half_;
        float out_ = max(d.x, d.y);
        if (out_ > 0.2) continue;
        float fill = 1.0 - smoothstep(-aa, aa, out_);
        vec2 q = p / half_ * 0.5 + 0.5;        // 0-1 vanaf linksonder
        vec3 e;
        if (uKind == 6) {                      // een blad: een blokje kleur, een kop en regels die een voor een getypt worden
          float row = floor((1.0 - q.y) * 16.0), fy = fract((1.0 - q.y) * 16.0), r = hash(vec3(row, k, float(j)));
          float line = step(3.0, row) * step(row, 13.0) * step(0.25, r), long_ = 0.12 + 0.76 * (0.45 + 0.55 * fract(r * 13.0));
          float typed = fract(uTime * 0.05 + h * 5.0) * 1.35 * 11.0 - (row - 3.0);        // de regels verschijnen van boven naar beneden
          long_ = min(long_, 0.12 + 0.76 * clamp(typed, 0.0, 1.0));
          float soft = clamp(w * 22.0, 0.02, 0.5);
          float ink = line * step(0.12, q.x) * (1.0 - smoothstep(long_ - 0.004, long_ + 0.004, q.x)) * smoothstep(0.30 - soft, 0.30 + soft, fy) * (1.0 - smoothstep(0.70 - soft, 0.70 + soft, fy));
          float logo = step(0.12, q.x) * step(q.x, 0.28) * step(0.84, q.y) * step(q.y, 0.94);
          e = mix(vec3(0.62, 0.60, 0.68), row < 4.0 ? vec3(0.06, 0.04, 0.10) : vec3(0.26, 0.24, 0.32), ink);
          e = mix(e, vec3(0.26, 0.004, 0.9), logo);
          e += vec3(0.5, 0.1, 1.0) * 1.6 * step(0.0, typed) * step(typed, 1.0) * line * exp(-abs(q.x - long_) * 60.0);
          e *= 0.55;
          sum += T * e * fill * lit * near;
          T *= 1.0 - fill * near * 0.94;
        } else {                               // een frame: vlak, rand en vier handgrepen; af en toe wordt er een gekozen
          float chosen = smoothstep(0.80, 0.9, sin(uTime * 0.35 + h * 60.0));
          vec3 hue = chosen > 0.0 ? mix(vec3(0.30, 0.10, 0.9), uMark, chosen) : vec3(0.30, 0.10, 0.9);
          float rim = 1.0 - smoothstep(0.018, 0.018 + aa, abs(out_));
          vec2 c = abs(abs(p) - half_);
          float grip = 1.0 - smoothstep(0.07, 0.07 + aa, max(c.x, c.y));
          float hill = step(q.y, 0.22 + 0.30 * (1.0 - abs(fract(q.x * 1.5 + h) * 2.0 - 1.0))), sun = 1.0 - smoothstep(0.13, 0.13 + aa, length(p - half_ * vec2(0.45, 0.42)));
          e = mix(vec3(0.16, 0.12, 0.34), hue * 0.45, hill) + vec3(1.0, 0.45, 0.06) * sun * 0.6;
          e = mix(e * fill * 0.75, hue * 1.3, rim);
          e = mix(e, vec3(0.9), grip);
          float on = max(fill, max(rim, grip));
          sum += T * e * on * lit * near;
          T *= 1.0 - on * near * 0.90;
        }
      }
    }
    if (uKind == 4) for (int i = 0; i < 9; i++) {      // een lijn die door de ruimte slingert, met een stip die eroverheen loopt
      float k = floor(-o.z / 3.0) + float(i);
      #define KNOT(n) vec3(cos((n) * 2.1) * 2.7, sin((n) * 2.1) * 2.1, -(n) * 3.0)
      vec3 a = KNOT(k), b = KNOT(k + 1.0) - a, w0 = a - o;
      float bb = dot(b, b), bd = dot(b, v), s = clamp((dot(w0, v) * bd - dot(w0, b)) / max(bb - bd * bd, 1e-4), 0.0, 1.0), t = max(dot(w0 + b * s, v), 0.3);
      float d = length(w0 + b * s - v * t), run = exp(-pow(abs(fract(uTime * 0.22) - s) * 14.0, 2.0)) * step(0.5, fract(k * 0.5) + 0.01);
      sum += uMark * (exp(-d * d / (0.00025 + px * px * t * t)) * 0.8 + run * exp(-d * d * 90.0) * 1.5) * exp(-t * 0.13) * smoothstep(0.3, 1.5, t);
    }
    col = col * T + sum * 1.15;
  } else if (uKind == 7) {                   // een koker van schermpjes, elk met een eigen tekening en een balk die volloopt
    const float R = 3.6;
    float a = dot(v.xy, v.xy), b = dot(o.xy, v.xy), c = dot(o.xy, o.xy) - R * R;
    float t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-6);
    FAR_AWAY(t);
    vec3 p = o + v * t;
    const float N = 9.0, LONG = 1.72;
    float ring = floor(p.z / LONG), an = fract(atan(p.x, p.y) / TAU + ring * 0.5 / N + uTime * 0.004 * (mod(ring, 2.0) < 0.5 ? 1.0 : -1.0)) * N;
    float cell = floor(an), h = hash(vec3(cell, ring, 3.0)), w = px * t / max(sqrt(a), 0.15), aa = w + 0.005;
    vec2 size = vec2(TAU * R / N, LONG), q = vec2(fract(an), fract(p.z / LONG)), m = (q - 0.5) * size;
    vec2 d = abs(m) - size * 0.5 + 0.22;
    float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.12, in_ = 1.0 - smoothstep(-aa, aa, edge);
    vec3 hue = 0.5 + 0.5 * cos(TAU * (h * 0.9 + vec3(0.0, 0.28, 0.55)));
    hue = mix(hue * hue, uMark, step(0.72, h));
    float hill = smoothstep(-aa, aa, 0.16 * sin(m.x * 3.0 + h * 20.0) - 0.22 + 0.2 * h - m.y), disc = 1.0 - smoothstep(0.17, 0.17 + aa, length(m - vec2(0.55 * (fract(h * 7.0) - 0.5), 0.28)));
    vec3 e = mix(hue * 0.30, hue * 0.09, hill) + mix(vec3(1.0, 0.75, 0.45), hue, 0.3) * disc * 0.5 * (1.0 - hill);
    float played = clamp(fract(uTime * (0.02 + 0.04 * fract(h * 11.0)) + h * 3.0) * 1.15, 0.0, 1.0), bar = smoothstep(aa, -aa, abs(m.y + size.y * 0.5 - 0.24) - 0.028);
    e = mix(e, q.x < 0.12 + 0.76 * played ? uMark * 1.5 : vec3(0.18), bar * step(0.12, q.x) * step(q.x, 0.88));
    float now_ = smoothstep(0.86, 0.95, sin(uTime * 0.5 + h * 50.0));                       // dit scherm is nu aan de beurt
    float tri = max(abs(m.y) * 0.87 + m.x * 0.5, -m.x) - 0.12;
    e = mix(e, vec3(1.0), (1.0 - smoothstep(-aa, aa, tri)) * (0.25 + 0.75 * now_));
    e *= in_;
    e += uMark * now_ * exp(-abs(edge) * 16.0) * 1.1;
    col = mix(col, e, exp(-t * 0.105) * step(p.z, 0.0));
  } else if (uKind == 8) {                   // een koker van lopende videoband; een lichtring strijkt de ruis eruit
    const float R = 3.6, AROUND = 36.0;
    float a = dot(v.xy, v.xy), b = dot(o.xy, v.xy), c = dot(o.xy, o.xy) - R * R;
    float t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-6);
    FAR_AWAY(t);
    vec3 p = o + v * t;
    float an = fract(atan(p.x, p.y) / TAU + 0.5), u = p.z / 1.7 + an * 2.0, k = floor(u), f = fract(u), w = px * t / max(sqrt(a), 0.15);
    float two = mod(k, 2.0), along = (an - (k - two) * 0.5) * AROUND + uTime * (two < 0.5 ? 0.9 : -0.7);        // twee banden om elkaar heen; along loopt door over de naad
    float aa = w / 1.7 + 0.004, tape = smoothstep(0.05 - aa, 0.05 + aa, f) * (1.0 - smoothstep(0.95 - aa, 0.95 + aa, f));
    float now_ = -mod(uTime * 2.2, 26.0) + floor(o.z / 26.0) * 26.0 + 13.0, past = mod(p.z - now_ + 13.0, 26.0) - 13.0;
    float clean = smoothstep(-0.25, 0.25, past);                                               // achter de ring is het beeld schoon
    float still = smoothstep(0.03, 0.14, w), snow = mix(hash(vec3(floor(along * 26.0), floor(f * 44.0), floor(uTime * 14.0))), 0.5, still);
    float tear = (hash(vec3(floor(f * 22.0), k, floor(uTime * 9.0))) - 0.5) * 0.9 * (1.0 - clean);
    float slant = along + f * 1.6 + tear, id = floor(slant), q = fract(slant), h = hash(vec3(id, two, 5.0));
    vec3 hue = h < 0.2 ? vec3(0.78, 0.095, 0.027) : h < 0.4 ? vec3(0.90, 0.39, 0.006) : h < 0.6 ? vec3(0.023, 0.34, 0.28) : h < 0.8 ? vec3(0.028, 0.133, 0.28) : vec3(0.20, 0.026, 0.105);
    float ab = w * AROUND / (TAU * R) + 0.02, bar = smoothstep(0.06 - ab, 0.06 + ab, q) * (1.0 - smoothstep(0.94 - ab, 0.94 + ab, q));
    float picture = smoothstep(0.17 - aa, 0.17 + aa, f) * (1.0 - smoothstep(0.83 - aa, 0.83 + aa, f));
    float shine = pow(0.5 + 0.5 * cos(TAU * (an * 3.0 + p.z * 0.05)), 14.0);
    vec3 e = vec3(0.060, 0.022, 0.012) * (0.7 + 0.5 * f) + vec3(0.55, 0.34, 0.22) * shine * 0.16;
    vec3 good = hue * (0.34 + 0.30 * smoothstep(0.17, 0.83, f)) * bar, bad = mix(vec3(dot(good, vec3(0.4))), good, 0.55) * 0.6 + vec3(0.30, 0.27, 0.32) * snow * snow * 0.75;
    e = mix(e, mix(bad, good + vec3(0.5) * shine * 0.12, clean), picture);
    e += uMark * exp(-abs(past) * 7.0) * (0.35 + 0.9 * picture);
    e = mix(uInk * 0.12, e, tape);
    col = mix(col, e, exp(-t * 0.105) * step(p.z, 0.0));
  } else if (uKind == 9) {                   // een koker van weekringen: zeven toetsen om je heen, en op elke ring licht een dag op
    const float R = 3.6, N = 7.0, LONG = 1.9;
    float a = dot(v.xy, v.xy), b = dot(o.xy, v.xy), c = dot(o.xy, o.xy) - R * R;
    float t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-6);
    FAR_AWAY(t);
    vec3 p = o + v * t;
    float ring = floor(p.z / LONG), an = fract(atan(p.x, p.y) / TAU + ring * 0.5 / N + uTime * 0.005 * (mod(ring, 2.0) < 0.5 ? 1.0 : -1.0)) * N;
    float day = floor(an), w = px * t / max(sqrt(a), 0.15), aa = w + 0.005;
    vec2 size = vec2(TAU * R / N, LONG), m = (vec2(fract(an), fract(p.z / LONG)) - 0.5) * size, d = abs(m) - size * 0.5 + 0.44;
    float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.26, key = 1.0 - smoothstep(-aa, aa, edge);
    float beat = uTime * 0.22 + hash(vec3(ring, 2.0, 7.0)) * 9.0, age = fract(beat), chosen = floor(hash(vec3(ring, floor(beat), 4.0)) * 6.999);
    float on = (1.0 - step(0.5, abs(day - chosen))) * smoothstep(0.0, 0.05, age) * smoothstep(1.0, 0.86, age);
    float sign_ = day < 0.5 || day > 5.5 ? 28.0 : day < 1.5 ? 22.0 : day < 2.5 ? 29.0 : day < 3.5 ? 32.0 : day < 4.5 ? 29.0 : 15.0;      // S M T W T F S
    float letter = glyph(vec2(0.5 - m.x / 1.15, 0.5 - m.y / 1.15), sign_, w / 1.15);
    vec3 e = mix(vec3(0.085, 0.018, 0.155), uMark * 0.80, on);
    e = mix(e, mix(vec3(0.72, 0.62, 0.82), vec3(0.020, 0.006, 0.030), on), letter) * key;
    e += uMark * on * exp(-abs(edge) * 9.0) * 0.55 + vec3(0.30, 0.10, 0.50) * exp(-abs(edge) * 40.0) * 0.25;
    col = mix(col, e, exp(-t * 0.105) * step(p.z, 0.0));
    float off = length(v.xy), turn = atan(v.x, v.y) / TAU * 7.0 + uTime * 0.12;                // in de verte de zon uit het beeldmerk
    float rays = (1.0 - smoothstep(0.20, 0.24, abs(fract(turn + 0.5) - 0.5))) * smoothstep(0.050, 0.055, off) * (1.0 - smoothstep(0.100, 0.106, off));
    col += (uMark * rays * 0.8 + vec3(1.0, 0.95, 0.9) * (1.0 - smoothstep(0.026, 0.030, off))) * step(v.z, 0.0);
  } else {
    vec2 box = uKind == 3 ? vec2(3.6, 2.8) : vec2(3.6, 2.5);
    vec2 tt = (sign(v.xy) * box - o.xy) / (abs(v.xy) + 1e-5) * sign(v.xy + 1e-9);
    bool side = tt.x < tt.y;
    float t = min(tt.x, tt.y);
    FAR_AWAY(t);
    vec3 p = o + v * t;
    float w = px * t, face = side ? (v.x > 0.0 ? 0.0 : 1.0) : (v.y > 0.0 ? 2.0 : 3.0);
    vec3 e = vec3(0.0);
    if (uKind == 2) {                        // schappen vol streepjescodes, met een scanner die erlangs strijkt
      float laser = -mod(uTime * 5.0, 26.0) + floor(o.z / 26.0) * 26.0 + 13.0;
      float beam = exp(-pow(abs(mod(p.z - laser + 13.0, 26.0) - 13.0) * 9.0, 1.0));
      if (side) {
        float shelf = floor((p.y + 2.5) / 1.66), fy = fract((p.y + 2.5) / 1.66), cell = floor(p.z / 2.3 + shelf * 0.37), fz = fract(p.z / 2.3 + shelf * 0.37);
        float label = step(0.10, fz) * step(fz, 0.90) * step(0.14, fy) * step(fy, 0.86);
        float bar = floor(fz * 62.0), on = step(0.46, hash(vec3(floor(bar * 0.62), cell, shelf + face * 7.0))) * step(0.15, fz) * step(fz, 0.85) * step(0.30, fy);
        float blurry = smoothstep(0.02, 0.09, w);
        float ink = mix(on, 0.5 * step(0.15, fz) * step(fz, 0.85) * step(0.30, fy), blurry);
        vec2 q = vec2((face < 0.5 ? fz : 1.0 - fz) * 9.0 - 1.0, (fy - 0.155) / 0.14);
        if (q.x > 0.0 && q.x < 7.0 && q.y > 0.0 && q.y < 1.0) ink = max(ink, glyph(fract(vec2(q.x, q.y)), floor(hash(vec3(floor(q.x), cell, shelf)) * 10.0), w * 5.0));
        vec3 paper = hash(vec3(cell, shelf, face + 2.0)) > 0.62 ? uMark : vec3(0.80, 0.84, 0.78);
        e = mix(vec3(0.010, 0.05, 0.03), paper * 0.42, label) * (1.0 - 0.95 * ink * label);
        e += vec3(1.0, 0.05, 0.03) * beam * 2.4;
      } else {
        float line = smoothstep(0.03 + w, 0.0, abs(fract(p.x / 1.2) - 0.5) * 1.2) + smoothstep(0.03 + w, 0.0, abs(fract(p.z / 2.3) - 0.5) * 2.3);
        e = vec3(0.02, 0.09, 0.055) + vec3(0.05, 0.20, 0.12) * line + vec3(1.0, 0.05, 0.03) * beam * 0.7;
      }
    } else if (uKind == 5) {                 // een planning langs de wanden: dagen achter elkaar, met een lijn die met de tijd meeloopt
      float now_ = -mod(uTime * 0.9, 22.0) + floor(o.z / 22.0) * 22.0 + 11.0;               // de tijd, elke 22 opnieuw
      float past = mod(p.z - now_ + 11.0, 22.0) - 11.0, line = exp(-abs(past) * 14.0);
      float day = abs(fract(p.z / 1.8) - 0.5) * 1.8, grid = 1.0 - smoothstep(0.010, 0.010 + w * 1.5, 0.9 - day);
      if (side) {
        float row = floor((p.y + 2.5) / 0.625), fy = fract((p.y + 2.5) / 0.625), shift = hash(vec3(row, face, 1.0)) * 9.0, slot = floor((p.z + shift) / 4.5), u = (fract((p.z + shift) / 4.5) - 0.5) * 4.5;
        float h = hash(vec3(slot, row, face + 4.0)), long_ = 0.55 + 1.45 * fract(h * 7.0);
        vec2 d = abs(vec2(u, (fy - 0.5) * 0.625)) - vec2(long_, 0.20) + 0.10;
        float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.10, bar = (1.0 - smoothstep(-w, w + 0.006, edge)) * step(0.18, h);
        vec3 hue = h < 0.42 ? vec3(0.02, 0.44, 0.44) : h < 0.62 ? uMark : h < 0.80 ? vec3(0.40, 0.17, 0.95) : vec3(0.62, 0.70, 0.72);
        float done = smoothstep(-0.02, 0.02, past);                                            // wat geweest is, is ingevuld
        e = vec3(0.004, 0.030, 0.036) + vec3(0.02, 0.16, 0.18) * grid * 0.8;
        e = mix(e, hue * mix(0.10, 0.55, done), bar);
        e += hue * bar * exp(-abs(edge + 0.02) * 60.0) * 0.45;
      } else e = vec3(0.004, 0.036, 0.044) + vec3(0.03, 0.22, 0.25) * grid;
      e += uMark * line * 1.5;
    } else {                                 // gangen van kruiswoordvakjes waar steeds letters in verschijnen
      vec2 g = (side ? vec2(-p.z * (face < 0.5 ? -1.0 : 1.0), p.y) : vec2(p.x, -p.z * (face < 2.5 ? -1.0 : 1.0))) / 0.8;
      vec2 id = floor(g), q = fract(g);
      float h = hash(vec3(id, face * 5.0 + 1.0)), edge = min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y));
      vec3 hue = face < 0.5 ? vec3(0.02, 0.28, 0.84) : face < 1.5 ? vec3(0.92, 0.31, 0.01) : face < 2.5 ? vec3(0.24, 0.54, 0.01) : vec3(0.37, 0.08, 0.64);
      float open_ = step(0.30, h), frame_ = smoothstep(0.035 + w, 0.035, edge);
      float beat = uTime * 0.16 + h * 9.0, age = fract(beat);
      float letter = glyph(q * 1.25 - 0.125, 10.0 + floor(hash(vec3(id, floor(beat) + face)) * 26.0), w * 1.5) * step(0.52, fract(h * 13.0)) * smoothstep(0.0, 0.03, age) * smoothstep(1.0, 0.9, age);
      float fresh = exp(-age * 14.0) * step(0.52, fract(h * 13.0));
      e = open_ * (hue * 0.30 + vec3(0.02)) + open_ * letter * vec3(0.95, 0.97, 1.0) * 0.8 + open_ * fresh * hue * 1.6;
      e = mix(e, hue * 0.75, frame_ * 0.8);
    }
    col = mix(col, e, exp(-t * 0.100) * step(p.z, 0.0));
  }
  col = mix(fog * 0.55, col, uLoud);
  // zwevende stofjes, zodat je voelt dat je beweegt
  for (int l = 0; l < 3; l++) {
    float far = 1.6 + float(l) * 2.4;
    vec3 q = (o + v * far) * 1.5, id = floor(q);
    float h = hash(id + 5.0);
    if (h < 0.10) { vec3 c = fract(q) - 0.3 - 0.4 * vec3(hash(id + 1.0), hash(id + 2.0), hash(id + 3.0)); c -= v * dot(c, v); col += vec3(1.0, 0.93, 0.8) * exp(-dot(c, c) * 2600.0) * 0.35; }
  }
  outColor = vec4(min(col, vec3(8.0)) * uFade, ALPHA);
}`;

// ------------------------------------------------------------------ opeenvolgende beelden mengen tegen kartels
export const BLEND = HEAD + `
uniform sampler2D uNow;
uniform sampler2D uPast;
uniform float uKeep;
uniform mat3 uTurn;        // van de kijkrichting nu naar die van het vorige beeld
uniform vec3 uLens;        // tangens van de beeldhoek en verschuiving nu; tangens 0 = niet meedraaien
uniform vec3 uLensPast;
uniform vec3 uMove;        // alleen VR: hoever je oog sinds het vorige beeld verschoof
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 top = textureSize(uNow, 0) - 1;
  vec3 c = texelFetch(uNow, p, 0).rgb;
  vec3 lo = c, hi = c;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 s = texelFetch(uNow, clamp(p + ivec2(x, y), ivec2(0), top), 0).rgb;
    lo = min(lo, s); hi = max(hi, s);
  }
  vec3 past;
  float keep = uKeep;
#ifdef VR                  // we weten hoe ver weg alles is, dus ook na een stap opzij weten we waar dit punt net nog stond
  vec2 size = vec2(top + 1);
  vec3 d = uTurn * (normalize(eyeRay(gl_FragCoord.xy, size)) * min(texelFetch(uNow, p, 0).a, 500.0)) + uMove;
  vec2 uv = pack((d.xy / d.z - uEye.zw) / uEye.xy) * 0.5 + 0.5;
  if (d.z <= 0.0 || any(greaterThan(abs(uv - 0.5), vec2(0.5)))) keep = 0.0;
  past = texture(uPast, uv).rgb;
#else
  if (uLens.x > 0.0) {     // draai je alleen je hoofd, dan pakken we het punt waar dit net nog stond: zo blijven de boeken scherp
    vec2 size = vec2(top + 1);
    vec3 d = uTurn * vec3(((gl_FragCoord.xy * 2.0 - size) / size.y + uLens.yz) * uLens.x, 1.0);
    vec2 uv = ((d.xy / d.z / uLensPast.x - uLensPast.yz) * size.y / size + 1.0) * 0.5;
    if (d.z <= 0.0 || any(greaterThan(abs(uv - 0.5), vec2(0.5)))) keep = 0.0;
    past = texture(uPast, uv).rgb;
  } else past = texelFetch(uPast, p, 0).rgb;
#endif
  past = clamp(past, lo, hi);
  // mengen op zichtbare helderheid, anders winnen felle puntjes altijd
  c = c / (1.0 + c); past = past / (1.0 + past);
  vec3 m = mix(c, past, keep);
  outColor = vec4(m / max(1.0 - m, 1e-3), 1.0);
}`;

// ------------------------------------------------------------------ gloed
export const DOWN = HEAD + `
uniform sampler2D uTex;
uniform vec2 uPx;
uniform float uFirst;
void main() {
  vec2 uv = gl_FragCoord.xy * uPx;
  vec2 o = uPx * 0.5;
  vec3 c = texture(uTex, uv).rgb * 4.0;
  c += texture(uTex, uv + vec2(-o.x, -o.y)).rgb + texture(uTex, uv + vec2(o.x, -o.y)).rgb;
  c += texture(uTex, uv + vec2(-o.x, o.y)).rgb + texture(uTex, uv + vec2(o.x, o.y)).rgb;
  c /= 8.0;
  if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.35, 1.3, l); }
  outColor = vec4(c, 1.0);
}`;

export const UP = HEAD + `
uniform sampler2D uTex;
uniform vec2 uPx;
uniform float uGain;
void main() {
  vec2 uv = gl_FragCoord.xy * uPx;
  vec2 o = uPx;
  vec3 c = vec3(0.0);
  c += texture(uTex, uv + vec2(-o.x * 2.0, 0.0)).rgb + texture(uTex, uv + vec2(o.x * 2.0, 0.0)).rgb;
  c += texture(uTex, uv + vec2(0.0, -o.y * 2.0)).rgb + texture(uTex, uv + vec2(0.0, o.y * 2.0)).rgb;
  c += 2.0 * (texture(uTex, uv + vec2(-o.x, o.y)).rgb + texture(uTex, uv + vec2(o.x, o.y)).rgb);
  c += 2.0 * (texture(uTex, uv + vec2(-o.x, -o.y)).rgb + texture(uTex, uv + vec2(o.x, -o.y)).rgb);
  outColor = vec4(c / 12.0 * uGain, 1.0);
}`;

export const FINAL = HEAD + `
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uPx;
uniform float uTime;
uniform float uRush;      // hoe hard je valt: trekt het beeld uit naar het midden
void main() {
  vec2 uv = gl_FragCoord.xy * uPx;
  vec3 c = vec3(0.0);
  if (uRush > 0.004) {
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + j) / 14.0;
      vec3 w = vec3(1.0 - k, 1.0 - abs(2.0 * k - 1.0), k) + 0.15;   // rood en blauw schuiven uit elkaar
      c += w * texture(uScene, uv + (0.5 - uv) * k * uRush * 0.42).rgb;
      sum += w;
    }
    c /= sum;
  } else c = texture(uScene, uv).rgb;
  c += texture(uBloom, uv).rgb * (0.42 + uRush * 0.35);
  vec2 q = uv - 0.5;
  c *= 1.0 - dot(q, q) * 0.55;
  c *= 0.92;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  outColor = vec4(c + (g - 0.5) * 0.022, 1.0);
}`;
