// Het geluid van het brein, live berekend: een diepe ruimte, signalen die aankomen en per onderwerp een eigen klank.
// Welke klank bij welk onderwerp hoort, staat in data.js (klank).

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
// Elk onderwerp zijn eigen toon, samen één akkoord in b klein.
const TONEN = [66, 71, 74, 78, 81, 85, 88];

export function createKlank(ctx, uit) {
  const nu = () => ctx.currentTime + 0.01;
  const gain = (v, naar) => { const g = ctx.createGain(); g.gain.value = v; g.connect(naar); return g; };
  const hoofd = gain(0, uit);

  // galm, zodat alles van binnenuit klinkt
  const zaal = ctx.createConvolver();
  {
    const n = Math.floor(ctx.sampleRate * 3.4), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let laag = 0;
      for (let i = 0; i < n; i++) { const t = i / n; laag += (Math.random() * 2 - 1 - laag) * (0.42 - 0.34 * t); d[i] = laag * (1 - t) ** 2.4 * Math.min(1, i / 600); }
    }
    zaal.buffer = b;
  }
  zaal.connect(gain(0.9, hoofd));
  const droog = gain(1, hoofd);
  droog.connect(zaal);

  const ruis = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = ruis.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  function toon(freq, t, duur, vol, { soort = 'sine', aan = 0.008, pan = 0, naar = freq, laagdoor = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = soort;
    o.frequency.setValueAtTime(freq, t);
    if (naar !== freq) o.frequency.exponentialRampToValueAtTime(naar, t + duur * 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + aan);
    g.gain.exponentialRampToValueAtTime(0.0001, t + aan + duur);
    p.pan.value = pan;
    let uitgang = o;
    if (laagdoor) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = laagdoor; o.connect(f); uitgang = f; }
    uitgang.connect(g).connect(p).connect(droog);
    o.start(t); o.stop(t + aan + duur + 0.05);
  }
  function suis(t, duur, van, tot, vol, { q = 1, aan = 0.02 } = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ruis; s.loop = true;
    f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(van, t); f.frequency.exponentialRampToValueAtTime(tot, t + duur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + aan);
    g.gain.exponentialRampToValueAtTime(0.0001, t + aan + duur);
    s.connect(f).connect(g).connect(droog);
    s.start(t, Math.random()); s.stop(t + aan + duur + 0.05);
  }
  // zacht glasachtig: grondtoon met een snel uitstervende boventoon
  const glas = (midi, t, vol, pan = 0) => { toon(hz(midi), t, 1.3, vol, { pan }); toon(hz(midi) * 3.01, t, 0.35, vol * 0.3, { pan }); };

  // ---------------------------------------------------------------- de ruimte
  {
    const f = ctx.createBiquadFilter(), g = gain(0.5, droog), golf = ctx.createOscillator(), diep = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 2;
    golf.frequency.value = 0.07; diep.gain.value = 190; golf.connect(diep).connect(f.frequency); golf.start();
    f.connect(g);
    [[35, 0.17], [42, 0.10], [47, 0.08], [54, 0.05], [62, 0.035]].forEach(([m, v], i) => {
      for (const ver of [-5, 6]) {
        const o = ctx.createOscillator(), a = ctx.createGain(), p = ctx.createStereoPanner(), adem = ctx.createOscillator(), hoe = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = ver;
        a.gain.value = v; adem.frequency.value = 0.05 + i * 0.023; hoe.gain.value = v * 0.45;
        p.pan.value = ver > 0 ? 0.5 : -0.5;
        adem.connect(hoe).connect(a.gain); adem.start();
        o.connect(a).connect(p).connect(f); o.start();
      }
    });
  }

  // ---------------------------------------------------------------- een klank per onderwerp
  const KLANKEN = {
    stijgend(t) { [59, 62, 66, 71, 74].forEach((m, i) => { toon(hz(m), t + i * 0.11, 0.9, 0.09, { soort: 'triangle', pan: -0.4 + i * 0.2 }); toon(hz(m + 12), t + i * 0.11, 0.4, 0.025); }); },
    bliepjes(t) { [78, 90, 83, 78, 95, 85, 90].forEach((m, i) => toon(hz(m), t + i * 0.085, 0.07, 0.035, { soort: 'square', aan: 0.002, laagdoor: 2600, pan: i % 2 ? 0.5 : -0.5 })); suis(t, 0.5, 3000, 5200, 0.02, { q: 8 }); },
    // twee stemmen die om de beurt iets zeggen, zonder woorden
    gesprek(t) { [[62, 66, 64], [57, 55, 59]].forEach((zin, k) => zin.forEach((m, i) => { const s = t + k * 0.62 + i * 0.17; for (const [form, v] of [[1, 0.075], [2.7, 0.03], [5.2, 0.012]]) toon(hz(m) * form, s, 0.16, v, { soort: 'triangle', aan: 0.03, naar: hz(m + (i - 1) * 2) * form, pan: k ? 0.5 : -0.5 }); })); },
    hartslag(t) { [0, 0.24, 0.78, 1.02, 1.5, 1.74].forEach((s, i) => { toon(i % 2 ? 66 : 82, t + s, 0.24, i % 2 ? 0.30 : 0.42, { naar: 38, aan: 0.006 }); suis(t + s, 0.05, 300, 160, 0.10); }); },
    gitaar(t) { [47, 54, 59, 62, 66, 74].forEach((m, i) => snaar(hz(m), t + i * 0.075, 0.19, -0.35 + i * 0.14)); },
    golven(t) { suis(t, 2.4, 380, 1500, 0.13, { q: 0.6, aan: 0.9 }); [83, 78, 86, 81].forEach((m, i) => glas(m, t + 0.35 + i * 0.28, 0.035, 0.5 - i * 0.3)); },
  };
  // Een getokkelde snaar: een plofje ruis dat rondloopt en steeds doffer wordt (Karplus-Strong).
  function snaar(freq, t, vol, pan) {
    const n = Math.round(ctx.sampleRate / freq), len = Math.floor(ctx.sampleRate * 1.8), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    for (let i = n; i < len; i++) d[i] = (d[i - n] + d[i - n + 1]) * 0.4985;
    for (let i = 0; i < 400; i++) d[len - 1 - i] *= i / 400;
    const s = ctx.createBufferSource(), g = gain(vol, droog), p = ctx.createStereoPanner();
    s.buffer = b; p.pan.value = pan;
    s.connect(p).connect(g); s.start(t);
  }

  let vorige = 0;
  return {
    aanUit: (aan) => hoofd.gain.setTargetAtTime(aan ? 1 : 0, ctx.currentTime, aan ? 0.6 : 0.12),
    zweef: (toonNr, sterk, skill) => glas(TONEN[toonNr % 7] + (skill ? 12 : 0), nu(), 0.022 + sterk * 0.0035),
    vlieg(toonNr, klank, soort) {
      const t = nu();
      suis(t, 1.1, 260, soort === 'hub' ? 420 : 1300, 0.16, { q: 0.8, aan: 0.45 });
      if (soort === 'cat' && KLANKEN[klank]) KLANKEN[klank](t + 0.35);
      else if (soort === 'hub') [59, 66, 71, 74, 78].forEach((m, i) => glas(m, t + 0.2 + i * 0.07, 0.05, (i - 2) * 0.3));
      else [0, 7, 12].forEach((s, i) => glas(TONEN[toonNr % 7] + s, t + 0.35 + i * 0.1, 0.045));
    },
    // een signaal komt aan bij een neuron
    signaal(toonNr, sterk, pan) {
      const t = nu();
      if (t - vorige < 0.16) return;
      vorige = t;
      glas(TONEN[toonNr % 7] + (Math.random() < 0.3 ? 12 : 0), t, 0.006 + sterk * 0.0016, pan);
    },
    tik: () => toon(1250, nu(), 0.05, 0.03, { aan: 0.002 }),
  };
}

// De geluidsknop. Los geopend mag geluid pas na een klik; binnen de hoofdpagina speelt het mee met het geluid daar.
export function createGeluid(knop, host) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let ctx = null, klank = null, aan = false;
  const toon = () => { knop.textContent = aan ? 'Geluid uit' : 'Geluid aan'; };
  function zet(wil) {
    if (host && wil !== host.on) host.setSound(wil);
    if (wil && !klank) {
      const mee = host?.sound();
      if (!mee && !Ctx) return;
      if (mee) ctx = mee.ctx; else ctx = new Ctx();
      let uit = mee?.out;
      if (!uit) { uit = ctx.createDynamicsCompressor(); uit.threshold.value = -10; uit.ratio.value = 8; uit.connect(ctx.destination); }
      klank = createKlank(ctx, uit);
    }
    aan = wil;
    if (aan && !host) ctx.resume();
    klank?.aanUit(aan);
    if (!host) try { localStorage.setItem('sound', aan ? '1' : '0'); } catch { /* privémodus */ }
    toon();
  }
  knop.addEventListener('click', () => zet(!aan));
  if (!host) {
    document.addEventListener('visibilitychange', () => { if (ctx && aan) document.hidden ? ctx.suspend() : ctx.resume(); });
    // Stond het geluid op de site al aan? Dan begint het hier bij de eerste klik.
    let graag = false;
    try { graag = localStorage.getItem('sound') === '1'; } catch { /* privémodus */ }
    if (graag) addEventListener('pointerdown', (e) => { if (!aan && !knop.contains(e.target)) zet(true); }, { once: true, capture: true });
  }
  // Na een telefoontje of een andere app laat een iPhone het geluid pas weer toe bij een nieuwe tik.
  for (const e of ['touchend', 'click']) addEventListener(e, () => { if (ctx && aan && ctx.state !== 'running') ctx.resume().catch(() => {}); }, { capture: true, passive: true });
  toon();
  return { zet, stil: () => klank?.aanUit(false), speel(naam, ...args) { if (aan) klank?.[naam](...args); } };
}
