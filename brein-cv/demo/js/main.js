import { profiel, categorieen, verbindingen } from './data.js';
import { createUI } from './ui.js';
import { createGeluid } from './geluid.js';

let brain = null, scherp = 0;

// Draait dit binnen de hoofdpagina, achter het gat in de boekenkast? Dan praten we met die pagina.
const host = location.search === '?binnen' && parent !== window ? parent.breinHost : null;
const geluid = createGeluid(document.getElementById('btn-geluid'), host);
const nummer = (node) => (node.type === 'hub' ? 6 : categorieen.indexOf(node.cat));
let boven = null;
if (host) {
  const terug = document.getElementById('terug');
  terug.querySelector('.lang').textContent = ' door de boekenkast';
  terug.addEventListener('click', (e) => { e.preventDefault(); geluid.stil(); host.back(); });
  // de veilige randen bij een inkeping in het scherm kent alleen de hoofdpagina
  const randen = () => host.edges?.forEach((v, i) => document.documentElement.style.setProperty(['--st', '--sr', '--sb', '--sl'][i], `${v}px`));
  for (const e of ['resize', 'brein-binnen']) addEventListener(e, randen);
}
let achter = !!host;                               // nog achter de boekenkast: dan zijn de namen niet te zien

const wide = matchMedia('(min-width: 900px) and (min-height: 561px)');
const onderin = matchMedia('(max-width: 720px) and (min-height: 561px), (max-width: 720px) and (orientation: portrait)'); // zelfde maten als in style.css

const ui = createUI({
  profiel,
  categorieen,
  verbindingen,
  onSelect: (id) => select(id),
  // Het beeld schuift opzij voor het paneel: rechts op brede schermen, onderin op mobiel.
  onPanel: (panel) => {
    if (!panel) brain?.setInset(0, 0);
    else if (!onderin.matches) brain?.setInset(panel.offsetWidth + 26, 0);
    else brain?.setInset(0, panel.offsetHeight + 12);
  },
});

function select(id) {
  const node = brain?.getNode(id);
  if (!node) return;
  brain.focus(id);
  ui.showNode(node);
  ui.tooltip.hide();
  geluid.speel('vlieg', nummer(node), node.cat?.klank, node.type);
  history.replaceState(null, '', id === 'hub' ? location.pathname : `#${encodeURIComponent(id)}`);
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

document.getElementById('btn-lijst').addEventListener('click', () => geluid.speel('tik'));
document.querySelector('.panel-close').addEventListener('click', () => geluid.speel('tik'));
document.getElementById('btn-overzicht').addEventListener('click', () => select('hub'));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented) select('hub');
});

async function start() {
  if (!webglAvailable()) { ui.fallback(); return host?.ready(); }
  try {
    const { createBrain } = await import('./brain.js');
    brain = await createBrain(document.getElementById('scene'), { profiel, categorieen, verbindingen }, {
      onHover: (node, x, y) => {
        if (node && node !== boven) geluid.speel('zweef', nummer(node), node.intensiteit, node.type === 'skill');
        boven = node;
        if (node) ui.tooltip.show(node, x, y); else ui.tooltip.hide();
      },
      onSignal: (node, x) => geluid.speel('signaal', nummer(node), node.intensiteit, Math.max(-0.8, Math.min(0.8, x))),
      onSelect: (node) => select(node.id),
      pauze: host && (() => {
        if (!host.wants(performance.now())) return true;
        // de hoofdpagina bepaalt hoe fijn we tekenen: achter de kast anders dan in beeld
        const wil = host.calmly;
        if (brain && wil !== scherp) brain.setScherpte(scherp = wil);
        return false;
      }),
      onBeeld: host && ((canvas) => host.frame(canvas)),
      zonderNamen: () => achter,
    }, { meteen: !!host });
    ui.hideLoader();

    // Een link als index.html#cat:sport opent direct dat onderwerp.
    const fromHash = decodeURIComponent(location.hash.slice(1));
    if (fromHash && brain.getNode(fromHash)) select(fromHash);
    else if (host) {
      let straks = 0;
      addEventListener('brein-binnen', () => {
        geluid.zet(host.on);
        clearTimeout(straks);
        achter = false;
        if (wide.matches) straks = setTimeout(() => ui.showNode(brain.getNode('hub')), 3200);
      });
      // weer achter de kast: terug naar het overzicht, zonder paneel of geluid
      addEventListener('brein-buiten', () => {
        clearTimeout(straks);
        straks = setTimeout(() => { achter = true; }, 800);
        ui.hidePanel(); ui.tooltip.hide(); ui.closeList();
        brain.focus('hub');
      });
    }
    else if (wide.matches) setTimeout(() => ui.showNode(brain.getNode('hub')), 2600);
    setTimeout(() => host?.ready(), 400);
  } catch (err) {
    console.error(err);
    ui.fallback();
    host?.ready();
  }
}

start();
