const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const safeUrl = (url = '') => (/^(https?:|mailto:|tel:)/i.test(url) ? url : '#');

const KANTEN = [
  { key: 'zakelijk', titel: 'Zakelijk', sub: 'linkerhersenhelft' },
  { key: 'persoonlijk', titel: 'Persoonlijk', sub: 'rechterhersenhelft' },
];

const kantVan = (c) => (c.kant === 'persoonlijk' ? 'persoonlijk' : 'zakelijk');

export function createUI({ profiel, categorieen, verbindingen = [], onSelect, onPanel = () => {} }) {
  const $ = (id) => document.getElementById(id);
  const panel = $('panel');
  const body = $('panel-body');
  const tooltip = $('tooltip');
  const listView = $('list-view');

  $('naam').textContent = profiel.naam;
  $('titel').textContent = profiel.titel;
  document.title = `${profiel.naam} · Brein-CV`;

  const catsBy = (kant) => categorieen.filter((c) => kantVan(c) === kant);
  const catById = (id) => categorieen.find((c) => c.id === id);

  const meter = (v) =>
    `<div class="meter" role="meter" aria-valuemin="1" aria-valuemax="10" aria-valuenow="${v}" aria-label="Intensiteit ${v} van 10">
       <span style="width:${v * 10}%"></span>
     </div>
     <p class="meter-caption">Intensiteit <strong>${v}</strong>/10</p>`;

  const item = (naam, v, id, kleur) =>
    `<li><button type="button" class="item" data-select="${esc(id)}" style="--c:${esc(kleur)}">
       <span class="item-name">${esc(naam)}</span>
       <span class="bar"><span style="width:${v * 10}%"></span></span>
     </button></li>`;

  const contact = () =>
    (profiel.contact || [])
      .map((c) => `<a class="pill" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener">${esc(c.label)}</a>`)
      .join('');

  // ---------------------------------------------------------------- legend
  $('legend').innerHTML = KANTEN.map(
    (k) => `<div class="legend-group">
      <h3>${k.titel} <span>${k.sub}</span></h3>
      <div class="chips">${catsBy(k.key)
        .map((c) => `<button type="button" class="chip" data-select="cat:${esc(c.id)}" style="--c:${esc(c.kleur)}"><i></i>${esc(c.naam)}</button>`)
        .join('')}</div>
    </div>`,
  ).join('');

  // ---------------------------------------------------------------- panel
  function renderHub() {
    return `
      <p class="eyebrow">Brein-CV</p>
      <h2>${esc(profiel.naam)}</h2>
      <p class="lead">${esc(profiel.titel)}</p>
      <p>${esc(profiel.intro)}</p>
      <div class="pills">${contact()}</div>
      ${KANTEN.map(
        (k) => `<h3>${k.titel} <small>${k.sub}</small></h3>
          <ul class="items">${catsBy(k.key).map((c) => item(c.naam, c.intensiteit, `cat:${c.id}`, c.kleur)).join('')}</ul>`,
      ).join('')}
      <p class="note">Hoe dikker de verbinding, hoe meer ik ermee doe.</p>`;
  }

  function renderCat(c) {
    const skills = (c.skills || [])
      .map((s, i) => ({ s, i }))
      .sort((a, b) => b.s.intensiteit - a.s.intensiteit);
    const related = verbindingen
      .filter(([a, b]) => a === c.id || b === c.id)
      .map(([a, b]) => catById(a === c.id ? b : a))
      .filter(Boolean);
    return `
      <button type="button" class="back" data-select="hub">← Overzicht</button>
      <p class="eyebrow" style="--c:${esc(c.kleur)}">${kantVan(c) === 'zakelijk' ? 'Zakelijk' : 'Persoonlijk'}</p>
      <h2 style="--c:${esc(c.kleur)}">${esc(c.naam)}</h2>
      ${meter(c.intensiteit)}
      <p>${esc(c.omschrijving)}</p>
      <h3>Vaardigheden</h3>
      <ul class="items">${skills.map(({ s, i }) => item(s.naam, s.intensiteit, `skill:${c.id}:${i}`, c.kleur)).join('')}</ul>
      ${related.length
        ? `<h3>Verbonden met</h3><div class="chips">${related
            .map((r) => `<button type="button" class="chip" data-select="cat:${esc(r.id)}" style="--c:${esc(r.kleur)}"><i></i>${esc(r.naam)}</button>`)
            .join('')}</div>`
        : ''}`;
  }

  function renderSkill(c, s) {
    return `
      <button type="button" class="back" data-select="cat:${esc(c.id)}">← ${esc(c.naam)}</button>
      <p class="eyebrow" style="--c:${esc(c.kleur)}">${esc(c.naam)}</p>
      <h2 style="--c:${esc(c.kleur)}">${esc(s.naam)}</h2>
      ${meter(s.intensiteit)}
      ${s.omschrijving ? `<p>${esc(s.omschrijving)}</p>` : ''}
      ${s.sinds ? `<p class="meta">Sinds ${esc(s.sinds)}</p>` : ''}
      ${s.tags?.length ? `<div class="pills">${s.tags.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div>` : ''}`;
  }

  function showNode(node) {
    if (!node) return;
    body.innerHTML = node.type === 'hub' ? renderHub() : node.type === 'cat' ? renderCat(node.cat) : renderSkill(node.cat, node.skill);
    body.style.setProperty('--c', node.kleur);
    body.scrollTop = 0;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    document.body.classList.add('panel-open');
    onPanel(panel);
  }

  function hidePanel() {
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('panel-open');
    onPanel(null);
  }

  // ---------------------------------------------------------------- list view
  function renderList(note = '') {
    listView.innerHTML = `
      <div class="list-inner">
        <button type="button" class="list-close" data-close-list>← Terug naar het brein</button>
        ${note ? `<p class="note">${esc(note)}</p>` : ''}
        <h1>${esc(profiel.naam)}</h1>
        <p class="lead">${esc(profiel.titel)}</p>
        <p>${esc(profiel.intro)}</p>
        <div class="pills">${contact()}</div>
        ${KANTEN.map(
          (k) => `<section>
            <h2>${k.titel} <small>${k.sub}</small></h2>
            ${catsBy(k.key)
              .map(
                (c) => `<article style="--c:${esc(c.kleur)}">
                  <h3><i></i>${esc(c.naam)} <span class="lvl">${c.intensiteit}/10</span></h3>
                  <p>${esc(c.omschrijving)}</p>
                  <ul>${(c.skills || [])
                    .map(
                      (s) => `<li>
                        <div class="row"><strong>${esc(s.naam)}</strong><span class="bar"><span style="width:${s.intensiteit * 10}%"></span></span></div>
                        ${s.omschrijving ? `<p>${esc(s.omschrijving)}</p>` : ''}
                      </li>`,
                    )
                    .join('')}</ul>
                </article>`,
              )
              .join('')}
          </section>`,
        ).join('')}
      </div>`;
  }

  const isListOpen = () => !listView.hidden;
  function openList(note) {
    renderList(note);
    listView.hidden = false;
    listView.scrollTop = 0;
    listView.querySelector('.list-close').focus();
  }
  function closeList() {
    listView.hidden = true;
  }

  // ---------------------------------------------------------------- events
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-list]')) return closeList();
    const t = e.target.closest('[data-select]');
    if (t) onSelect(t.dataset.select);
  });
  $('btn-lijst').addEventListener('click', () => openList());
  panel.querySelector('.panel-close').addEventListener('click', hidePanel);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isListOpen()) {
      e.preventDefault();
      closeList();
    }
  });

  return {
    showNode,
    hidePanel,
    isListOpen,
    closeList,
    hideLoader: () => $('loader').classList.add('gone'),
    fallback() {
      $('loader').classList.add('gone');
      document.body.classList.add('no-3d');
      openList('De 3D-weergave wordt niet ondersteund in deze browser. Hieronder staat alles op een rij.');
    },
    tooltip: {
      show(node, x, y) {
        if (!node) return this.hide();
        const soort = node.type === 'hub' ? 'Centrum' : node.type === 'cat' ? 'Onderwerp' : node.cat.naam;
        tooltip.innerHTML = `<strong>${esc(node.naam)}</strong><span>${esc(soort)}${node.type === 'hub' ? '' : ` · ${node.intensiteit}/10`}</span>`;
        tooltip.style.setProperty('--c', node.kleur);
        tooltip.style.transform = `translate(${Math.min(x + 16, innerWidth - 220)}px, ${Math.min(y + 16, innerHeight - 76)}px)`;
        tooltip.classList.add('show');
      },
      hide() {
        tooltip.classList.remove('show');
      },
    },
  };
}
