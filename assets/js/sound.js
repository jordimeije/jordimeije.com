// Alle muziek en effecten worden hier live berekend. Er zijn geen opnames of bestaande melodieën gebruikt.
// De muziek is een eigen stuk in b klein, 6/8: orgel, een lage pedaaltoon en een zachte tik.

const EIGHTH = 0.31;
const BAR = 6;                       // achtsten per maat
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Per akkoord twee maten: bas, vier tonen voor de gebroken akkoorden en twee lange melodietonen.
const SONG = [
  { bass: 35, tones: [59, 62, 66, 73], tune: [78, 76] },
  { bass: 31, tones: [59, 62, 67, 69], tune: [74, 71] },
  { bass: 38, tones: [57, 62, 66, 69], tune: [73, 74] },
  { bass: 33, tones: [57, 61, 64, 71], tune: [76, 69] },
  { bass: 40, tones: [59, 64, 67, 74], tune: [71, 74] },
  { bass: 38, tones: [59, 62, 66, 71], tune: [78, 81] },
  { bass: 31, tones: [59, 62, 66, 69], tune: [79, 78] },
  { bass: 30, tones: [58, 61, 66, 71], tune: [73, 70] },
];
const FIGURE = [0, 2, 3, 1, 3, 2, 0, 1, 3, 2, 1, 2];
const PI = '31415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679';
const CHIMES = [66, 69, 71, 74, 76, 62, 73, 81, 64, 79, 78];  // elk project zijn eigen klok, Brein-CV als laatste

export function createSound(ctx) {
  const now = () => ctx.currentTime;
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };

  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.25;
  limit.connect(ctx.destination);
  const master = gain(0, limit);

  // galm van een grote ruimte
  const hall = ctx.createConvolver();
  {
    const len = Math.floor(ctx.sampleRate * 4.2), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let low = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        low += (Math.random() * 2 - 1 - low) * (0.55 - 0.45 * t); // hoge tonen sterven eerder uit
        d[i] = low * (1 - t) ** 2.6 * Math.min(1, i / 900);
      }
    }
    hall.buffer = b;
  }
  hall.connect(gain(0.95, master));

  const music = gain(1.2, master); music.connect(gain(0.75, hall));
  const fx = gain(1.4, master); fx.connect(gain(0.35, hall));

  const organ = ctx.createPeriodicWave(new Float32Array([0, 1, 0.55, 0.30, 0.26, 0.03, 0.10, 0.02, 0.09]), new Float32Array(9));
  const soft = ctx.createPeriodicWave(new Float32Array([0, 1, 0.22, 0.10, 0.03]), new Float32Array(5));

  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  // ---------------------------------------------------------------- muziek
  const layer = { pad: gain(1, music), bass: gain(1, music), arp: gain(0, music), high: gain(0, music), tune: gain(0, music), tick: gain(0, music), own: gain(0, music) };
  const MIX = {
    space: { pad: 1, bass: 0.9, arp: 0, high: 0, tune: 0, tick: 0 },
    shelves: { pad: 0.75, bass: 1, arp: 0.9, high: 0, tune: 0, tick: 0.7 },
    deep: { pad: 0.8, bass: 1, arp: 1, high: 0.55, tune: 0.8, tick: 0.7 },
    out: { pad: 1, bass: 1, arp: 0.5, high: 0.5, tune: 1, tick: 0 },
    memory: { pad: 0.9, bass: 0.5, arp: 0, high: 0.8, tune: 0.35, tick: 0 },
    brain: { pad: 0, bass: 0, arp: 0, high: 0, tune: 0, tick: 0 },
    // in een boek: elk project zijn eigen kleur, 'own' is wat alleen daar klinkt
    'pi-trainer': { pad: 0.6, bass: 0.8, arp: 0.6, high: 0.2, tune: 0, tick: 0.5, own: 1 },
    'scroll-patrol': { pad: 0.9, bass: 1, arp: 0.35, high: 0, tune: 0.5, tick: 0, own: 1 },
    'supermarkt-scan': { pad: 0.5, bass: 1, arp: 0.9, high: 0.3, tune: 0.5, tick: 1, own: 1 },
    'puzzel-samen': { pad: 0.9, bass: 0.7, arp: 0.5, high: 0.7, tune: 1, tick: 0, own: 1 },
    'in2canvas': { pad: 0.7, bass: 0.7, arp: 0.7, high: 0.4, tune: 0.4, tick: 0.3, own: 1 },
    'flowkip': { pad: 0.8, bass: 1, arp: 0.6, high: 0, tune: 0.6, tick: 1, own: 1 },
    'in2docs': { pad: 1, bass: 0.7, arp: 0.3, high: 0.5, tune: 0.7, tick: 0, own: 1 },
    'poke-app': { pad: 0.6, bass: 0.9, arp: 1, high: 0.5, tune: 0.8, tick: 0.5, own: 1 },
    'vhs-restauratie': { pad: 1, bass: 0.8, arp: 0.4, high: 0.3, tune: 0.9, tick: 0, own: 1 },
    'happy-doomsday': { pad: 0.8, bass: 0.9, arp: 0.5, high: 0.3, tune: 0.5, tick: 0.3, own: 1 },
    hush: { pad: 0.12, bass: 0, arp: 0, high: 0, tune: 0, tick: 0 },
  };
  let mood = '';
  function setMood(name, seconds = 2.5) {
    if (mood === name) return;
    mood = name;
    for (const k in layer) layer[k].gain.setTargetAtTime(MIX[name][k] ?? 0, now(), seconds / 3);
  }

  function tone(to, wave, midi, at, dur, vol, attack, release, pan = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.setPeriodicWave(wave);
    o.frequency.value = hz(midi);
    o.detune.value = (Math.random() - 0.5) * 7;
    p.pan.value = pan;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.setValueAtTime(vol, Math.max(at + attack, at + dur));
    g.gain.setTargetAtTime(0, Math.max(at + attack, at + dur), release / 4);
    o.connect(g).connect(p).connect(to);
    o.start(at);
    o.stop(at + Math.max(dur, attack) + release * 2);
  }

  let step = 0, next = 0;
  function playStep(n, at) {
    const chord = SONG[Math.floor(n / (BAR * 2)) % SONG.length], i = n % (BAR * 2), long = EIGHTH * BAR * 2;
    if (i === 0) {
      chord.tones.forEach((m, k) => tone(layer.pad, soft, m, at, long * 0.92, 0.050, 1.1, 2.2, (k - 1.5) * 0.4));
      tone(layer.pad, soft, chord.tones[0] - 12, at, long * 0.92, 0.07, 0.9, 2.0);
      tone(layer.bass, soft, chord.bass, at, long * 0.95, 0.17, 0.35, 1.2);
      tone(layer.bass, organ, chord.bass + 12, at, long * 0.95, 0.030, 0.5, 1.2);
    }
    if (i % BAR === 0) tone(layer.tune, organ, chord.tune[i / BAR], at, EIGHTH * 5, 0.045, 0.12, 1.4, 0.15);
    const accent = i % 3 === 0 ? 1 : 0.68;
    tone(layer.arp, organ, chord.tones[FIGURE[i]], at, EIGHTH * 0.8, 0.055 * accent, 0.018, 0.7, i % 2 ? 0.35 : -0.35);
    tone(layer.high, soft, chord.tones[FIGURE[(i + 5) % 12]] + 12, at, EIGHTH * 0.5, 0.042 * accent, 0.012, 0.9, i % 2 ? -0.6 : 0.6);
    if (i % 3 === 0) burst(layer.tick, at, 0.02, 'bandpass', 3400, 3400, 0.10, 6);
    own(n, i, at, chord);
  }
  function own(n, i, at, chord) {
    if (mood === 'pi-trainer') {                   // de melodie volgt de decimalen van pi
      const d = +PI[n % PI.length];
      tone(layer.own, soft, chord.tones[d % 4] + 12 + 12 * (d > 6), at, EIGHTH * 0.9, 0.060, 0.008, 1.1, (d - 4.5) / 6);
    } else if (mood === 'scroll-patrol') {         // tik, tak
      if (i % 3 === 0) { burst(layer.own, at, 0.035, 'bandpass', i % 6 ? 1500 : 2300, i % 6 ? 1300 : 2000, 0.55, 9, 0.001); thump(layer.own, at, i % 6 ? 210 : 280, 120, 0.06, 0.09); }
    } else if (mood === 'supermarkt-scan') {       // kassa's in de verte
      if ([0, 7, 9].includes(i) && Math.random() < 0.8) beep(layer.own, at, 0.018, i === 9 ? 1480 : 1976);
    } else if (mood === 'puzzel-samen') {          // steentjes die op hun plek vallen
      if (Math.random() < 0.30) click(layer.own, at, 0.20);
      if (i === 6) tone(layer.own, soft, chord.tones[3] + 12, at, EIGHTH, 0.05, 0.01, 1.2, 0.4);
    } else if (mood === 'in2canvas') {             // een pennenstreek, en een loopje omhoog langs de lijn
      if (i === 0 || i === 7) burst(layer.own, at, 0.26, 'bandpass', 1500, 3200, 0.10, 2.2, 0.10);
      if (i > 7) tone(layer.own, soft, chord.tones[i - 8] + 12, at, EIGHTH * 0.7, 0.05, 0.008, 0.9, (i - 9.5) / 3);
    } else if (mood === 'flowkip') {               // de werkdag tikt door, en aan het eind is er iets af
      if (i % 2 === 0) click(layer.own, at, 0.10);
      if (i === 9) { tone(layer.own, soft, chord.tones[2] + 12, at, EIGHTH * 0.6, 0.055, 0.006, 0.9, 0.3); tone(layer.own, soft, chord.tones[3] + 12, at + EIGHTH * 0.5, EIGHTH, 0.055, 0.006, 1.2, 0.3); }
    } else if (mood === 'in2docs') {               // iemand typt, met pauzes
      if (i % 6 !== 5) for (const d of [0, 0.5]) if (Math.random() < 0.62) click(layer.own, at + d * EIGHTH + Math.random() * 0.03, 0.07 + Math.random() * 0.06);
    } else if (mood === 'poke-app') {              // een vrolijk deuntje dat meehuppelt
      if ([0, 2, 3, 6, 8, 9, 11].includes(i)) tone(layer.own, organ, chord.tones[[0, 2, 3, 1, 2, 3, 2][[0, 2, 3, 6, 8, 9, 11].indexOf(i)]] + 12, at, EIGHTH * 0.45, 0.045, 0.006, 0.4, i % 2 ? 0.4 : -0.4);
    } else if (mood === 'vhs-restauratie') {       // de band loopt, met een toon die een beetje zweeft
      if (i % 3 === 0) burst(layer.own, at, EIGHTH * 2.4, 'bandpass', 420, 520, 0.05, 1.4, 0.12);
      if ([0, 4, 7, 10].includes(i)) { const m = chord.tones[[3, 2, 1, 2][[0, 4, 7, 10].indexOf(i)]] + 12; tone(layer.own, soft, m - 0.09, at, EIGHTH * 1.6, 0.034, 0.05, 1.3, -0.3); tone(layer.own, soft, m + 0.09, at + 0.02, EIGHTH * 1.6, 0.034, 0.05, 1.3, 0.3); }
    } else if (mood === 'happy-doomsday') {        // de week loopt rond in zevenen, dwars door de maat; zondag klinkt als een klok
      const d = n % 7;
      tone(layer.own, soft, chord.tones[d % 4] + 12 + 12 * (d > 3), at, EIGHTH * 0.8, 0.045, 0.006, 0.9, Math.sin(d * 0.9) * 0.6);
      if (d === 0) bell(chord.tones[0] + 12, at, 0.030, layer.own);
    }
  }
  // Plant de noten vooruit tot aan het opgegeven moment.
  function schedule(until) {
    if (!next) next = now() + 0.15;
    if (next < now()) next = now() + 0.05;
    while (next < until) { playStep(step++, next); next += EIGHTH; }
  }

  // ---------------------------------------------------------------- effecten
  function hiss(loop = true) {
    const s = ctx.createBufferSource();
    s.buffer = noise; s.loop = loop;
    return s;
  }
  function burst(to, at, dur, type, from, till, vol, q = 1, attack = 0.004) {
    const s = hiss(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(till, at + dur);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + dur);
    s.connect(f).connect(g).connect(to);
    s.start(at, Math.random() * 2);
    s.stop(at + dur + attack + 0.05);
  }
  function thump(to, at, from, till, dur, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(till, at + dur * 0.6);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(to);
    o.start(at); o.stop(at + dur + 0.05);
  }
  function bell(midi, at, vol, to = fx) {
    [[1, 1, 3.2], [2.0, 0.5, 2.2], [2.99, 0.28, 1.4], [5.4, 0.12, 0.7]].forEach(([r, v, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz(midi) * r;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol * v, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(g).connect(to);
      o.start(at); o.stop(at + d + 0.05);
    });
  }

  // Wind die harder waait naarmate je sneller beweegt.
  const wind = { g: ctx.createGain(), f: ctx.createBiquadFilter() };
  {
    const s = hiss();
    wind.f.type = 'bandpass'; wind.f.frequency.value = 260; wind.f.Q.value = 0.7;
    wind.g.gain.value = 0;
    s.connect(wind.f).connect(wind.g).connect(fx);
    s.start();
  }
  function motion(speed) {
    const v = Math.min(1, speed);
    wind.g.gain.setTargetAtTime(v * 0.30, now(), 0.12);
    wind.f.frequency.setTargetAtTime(220 + v * 900, now(), 0.15);
  }

  // Een klap met een lange galm: door de horizon.
  function boom(at = now(), vol = 0.7) {
    thump(fx, at, 95, 27, 2.6, 0.95 * vol);
    burst(fx, at, 1.8, 'lowpass', 900, 60, 0.5 * vol);
    [59, 66, 71, 78, 83].forEach((m, i) => bell(m, at + 0.10 + i * 0.09, 0.055 * vol));
  }

  // De val: gerommel en suizen zwellen aan, de hartslag versnelt, en op de horizon valt alles stil.
  let falling = null;
  function fall(seconds, silence, dive) {
    stopFall();
    const t0 = now() + 0.02, t1 = t0 + seconds, bus = gain(0.42, fx);
    falling = bus;
    setMood('hush', 1.2);
    const swell = (node, a, b, power) => {
      const curve = Float32Array.from({ length: 64 }, (_, i) => a + (b - a) * (i / 63) ** power);
      node.setValueCurveAtTime(curve, t0, seconds);
    };
    const strand = (type, f0, f1, q, vol, power) => {
      const s = hiss(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = type; f.Q.value = q;
      swell(f.frequency, f0, f1, 2.4); swell(g.gain, 0, vol, power);
      s.connect(f).connect(g).connect(bus);
      s.start(t0, Math.random()); s.stop(t1 + 0.1);
    };
    strand('lowpass', 70, 420, 0.8, 1.0, 1.5);
    strand('bandpass', 240, 3600, 1.6, 0.42, 3);
    for (const [a, b, v] of [[116, 27, 0.34], [118.5, 28, 0.28], [58, 740, 0.07], [87, 1110, 0.05]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = v > 0.2 ? 'sine' : 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 1600;
      swell(o.frequency, a, b, v > 0.2 ? 1.4 : 3); swell(g.gain, 0, v, 1.8);
      o.connect(f).connect(g).connect(bus);
      o.start(t0); o.stop(t1 + 0.1);
    }
    for (let t = t0 + 0.2, gap = 1.05; t < t1 - 0.15; t += gap, gap = Math.max(0.13, gap * 0.86)) {
      const k = (t - t0) / seconds;
      thump(bus, t, 78, 38, 0.32, 0.30 + 0.45 * k);
    }
    bus.gain.setValueAtTime(0.42, t1 - 0.03);
    bus.gain.linearRampToValueAtTime(0, t1 + 0.03);

    // aan de andere kant: een klap, en de kasten schieten steeds langzamer voorbij
    const t2 = t1 + silence, after = gain(0.7, fx);
    falling = { gain: bus.gain, after };
    thump(after, t2, 95, 27, 2.6, 0.95);
    burst(after, t2, 1.8, 'lowpass', 900, 60, 0.5);
    [59, 66, 71, 78, 83].forEach((m, i) => bell(m, t2 + 0.10 + i * 0.09, 0.05, after));
    burst(after, t2, dive * 0.9, 'bandpass', 2600, 190, 0.55, 0.9, 0.08);
    for (let t = t2 + 0.05, gap = 0.05; t < t2 + dive * 0.86; t += gap, gap *= 1.19) burst(after, t, 0.10 + gap * 0.3, 'bandpass', 700, 260, 0.30, 1.4, 0.01);
  }
  function stopFall() {
    if (!falling) return;
    for (const g of [falling.gain, falling.after?.gain]) if (g) { g.cancelScheduledValues(now()); g.setTargetAtTime(0, now(), 0.05); }
    falling = null;
  }

  function book(i) {
    const t = now() + 0.01;
    burst(fx, t, 0.42, 'bandpass', 620, 1500, 0.30, 1.3, 0.12);   // karton langs hout
    burst(fx, t + 0.46, 0.09, 'lowpass', 1400, 300, 0.32, 0.8);
    thump(fx, t + 0.46, 150, 70, 0.20, 0.32);
    bell(CHIMES[i], t + 0.5, 0.085);
    bell(CHIMES[i] + 12, t + 0.62, 0.030);
  }
  function beep(to, at, vol, freq) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'square'; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = 4200;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.004); g.gain.setValueAtTime(vol, at + 0.09); g.gain.linearRampToValueAtTime(0, at + 0.11);
    o.connect(f).connect(g).connect(to); o.start(at); o.stop(at + 0.13);
  }
  function click(to, at, vol) { burst(to, at, 0.03, 'bandpass', 1700 + Math.random() * 900, 1200, vol, 4, 0.001); thump(to, at, 420, 190, 0.05, vol * 0.5); }
  const rustle = (at, vol) => burst(fx, at, 0.10 + Math.random() * 0.10, 'bandpass', 1800 + Math.random() * 1800, 3800, vol, 0.7, 0.03);

  // Het boek kraakt open en je wordt de bladzijde in getrokken.
  function openBook(at0 = 0) {
    const t = now() + 0.02 + at0;
    for (let i = 0; i < 5; i++) burst(fx, t + i * 0.07 + Math.random() * 0.02, 0.05, 'bandpass', 380 + i * 90, 300, 0.22, 5, 0.004);   // de rug kraakt
    for (let i = 0; i < 4; i++) rustle(t + 0.25 + i * 0.13, 0.16);
    [59, 66, 71, 78].forEach((m, i) => bell(m, t + 0.35 + i * 0.12, 0.045));
  }
  function inhale(seconds, at0 = 0) {
    const t = now() + 0.02 + at0;
    burst(fx, t, seconds * 0.25, 'bandpass', 300, 2800, 0.42, 1.1, seconds * 0.95);
    for (let i = 0; i < 16; i++) rustle(t + seconds * (i / 16) ** 0.6, 0.05 + 0.012 * i);    // bladzijden wapperen steeds sneller
    thump(fx, t + seconds, 90, 28, 1.8, 0.8);
    [83, 78, 90].forEach((m, i) => bell(m, t + seconds + 0.05 + i * 0.1, 0.04));
  }
  // Een bladzijde omslaan, met een klank die bij het boek hoort.
  function page(id) {
    const t = now() + 0.01;
    burst(fx, t, 0.34, 'bandpass', 900, 3600, 0.26, 0.7, 0.16);
    burst(fx, t + 0.30, 0.12, 'bandpass', 2600, 1000, 0.16, 0.9, 0.01);
    if (id === 'pi-trainer') [74, 78, 83].forEach((m, i) => bell(m + 12, t + 0.25 + i * 0.08, 0.022));
    else if (id === 'scroll-patrol') [0, 0.16, 0.32].forEach((d, i) => { burst(fx, t + 0.2 + d, 0.03, 'bandpass', i % 2 ? 1500 : 2300, 1400, 0.4, 9, 0.001); });
    else if (id === 'supermarkt-scan') beep(fx, t + 0.34, 0.05, 1976);
    else if (id === 'puzzel-samen') [0, 0.09, 0.16].forEach((d) => click(fx, t + 0.26 + d, 0.30));
    else if (id === 'in2canvas') burst(fx, t + 0.24, 0.30, 'bandpass', 1300, 3400, 0.22, 2.4, 0.12);
    else if (id === 'flowkip') [74, 81].forEach((m, i) => bell(m, t + 0.28 + i * 0.12, 0.030));
    else if (id === 'in2docs') [0, 0.07, 0.13, 0.22].forEach((d) => click(fx, t + 0.24 + d, 0.16));
    else if (id === 'poke-app') [78, 83, 86].forEach((m, i) => tone(fx, organ, m, t + 0.24 + i * 0.07, 0.05, 0.05, 0.005, 0.3));
    else if (id === 'happy-doomsday') [71, 73, 76, 78, 81, 83, 85].forEach((m, i) => bell(m, t + 0.20 + i * 0.05, 0.016));
    else if (id === 'vhs-restauratie') { thump(fx, t + 0.22, 170, 80, 0.10, 0.30); click(fx, t + 0.26, 0.30); burst(fx, t + 0.32, 0.55, 'bandpass', 500, 1500, 0.10, 3, 0.10); }
  }
  const digit = (d) => bell(71 + [0, 2, 3, 5, 7, 8, 10, 12, 14, 15][d], now(), 0.075);
  const wrong = () => { thump(fx, now(), 150, 70, 0.4, 0.5); tone(fx, organ, 46, now(), 0.25, 0.10, 0.01, 0.3); };

  const touch = (i = 0) => { bell(CHIMES[i] + 12, now(), 0.050); burst(fx, now(), 0.16, 'bandpass', 500, 900, 0.30, 1.2, 0.03); };
  function shut() {
    const t = now() + 0.01;
    burst(fx, t + 0.35, 0.40, 'bandpass', 1400, 560, 0.24, 1.3, 0.12);
    thump(fx, t + 0.80, 120, 55, 0.24, 0.42);
  }
  // Een rij boeken schuift opzij, en koud licht valt door het gat.
  function part() {
    const t = now() + 0.01;
    for (let i = 0; i < 6; i++) {
      burst(fx, t + i * 0.10, 0.30, 'bandpass', 420 + i * 60, 900 + i * 90, 0.16, 1.4, 0.06);
      thump(fx, t + 0.16 + i * 0.11 + Math.random() * 0.03, 130 - i * 6, 62, 0.16, 0.22);
    }
    [71, 78, 83, 85, 90].forEach((m, i) => bell(m, t + 0.7 + i * 0.14, 0.045));
  }
  // Door het gat heen: suizen, een diepe klap en een staart van klokjes.
  function through(seconds) {
    const t = now() + 0.02;
    burst(fx, t, seconds * 0.55, 'bandpass', 2400, 260, 0.40, 0.9, seconds * 0.45);
    thump(fx, t + seconds * 0.45, 88, 26, 2.2, 0.75);
    [90, 85, 83, 78, 73, 71].forEach((m, i) => bell(m, t + seconds * 0.5 + i * 0.12, 0.035));
  }

  const fade = (on) => { master.gain.cancelScheduledValues(now()); master.gain.setTargetAtTime(on ? 0.85 : 0, now(), on ? 0.35 : 0.12); };

  setMood('space', 0.1);
  return { schedule, setMood, motion, boom, fall, stopFall, book, shut, part, through, touch, openBook, inhale, page, digit, wrong, fade, bus: fx };
}

// De geluidsknop: het geluid start pas na een klik, want eerder staan browsers het niet toe.
export function soundSwitch(button) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let ctx = null, sound = null, on = false, ducked = false, mood = 'space';
  const show = () => { button.textContent = on ? 'Sound off' : 'Sound on'; };
  // remember = false: tijdelijk stil, zonder de voorkeur te vergeten
  function set(want, remember = true) {
    if (!Ctx) return;
    on = want;
    if (on && !ctx) {
      ctx = new Ctx();
      sound = createSound(ctx);
      setInterval(() => { if (on && ctx.state === 'running') sound.schedule(ctx.currentTime + 0.6); }, 120);
    }
    if (on) { ctx.resume(); sound.setMood(mood); } else sound?.stopFall();      // anders klinkt de rest van de val pas als het geluid weer aangaat
    sound?.fade(on && !ducked);
    if (!on && ctx) setTimeout(() => { if (!on) ctx.suspend(); }, 700);
    if (remember) try { localStorage.setItem('sound', on ? '1' : '0'); } catch { /* privémodus */ }
    show();
  }
  document.addEventListener('visibilitychange', () => { if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume().catch(() => {}); });
  // Na een telefoontje of een andere app laat een iPhone het geluid pas weer toe bij een nieuwe tik.
  for (const e of ['touchend', 'click']) addEventListener(e, () => { if (ctx && on && ctx.state !== 'running') ctx.resume().catch(() => {}); }, { capture: true, passive: true });
  button.addEventListener('click', () => set(!on));
  button.hidden = !Ctx;
  show();
  return {
    set,
    get on() { return on; },
    // Speelt er een video? Dan is alles hier stil tot die stopt.
    duck(v) { if (ducked !== v) { ducked = v; if (on) sound?.fade(!v); } },
    // de audio waar Brein-CV op mag meespelen als het binnen deze pagina draait
    share: () => (sound ? { ctx, out: sound.bus } : null),
    // Stond het geluid vorige keer aan? Dan komt het terug bij de eerste klik.
    resumeOnClick() {
      let liked = false;
      try { liked = localStorage.getItem('sound') === '1'; } catch { /* privémodus */ }
      if (liked) addEventListener('pointerdown', (e) => { if (!on && !button.contains(e.target)) set(true); }, { once: true });
    },
    // zo kan de rest van de site altijd geluid vragen, ook als het uit staat
    // De sfeer onthouden we ook als het geluid uit staat; gaat het later aan, dan past de muziek bij waar je bent.
    play(name, ...args) {
      if (name === 'setMood') mood = args[0]; else if (name === 'fall') mood = 'hush';
      if (on && sound) sound[name](...args);
    },
  };
}
