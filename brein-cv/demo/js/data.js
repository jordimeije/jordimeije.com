// ================================================================
//  JOUW BREIN-CV: pas hier je eigen gegevens aan
// ================================================================
//
//  intensiteit: 1 (af en toe) t/m 10 (dagelijks / expert).
//    Bepaalt de dikte van de verbinding, de grootte van het neuron
//    en hoeveel signalen er overheen flitsen.
//
//  kant: 'zakelijk'    -> linkerhersenhelft
//        'persoonlijk' -> rechterhersenhelft
//
//  kleur: elke CSS-kleur (hex werkt het best).
//
//  klank: wat je hoort als je naar het onderwerp vliegt. Kies uit
//    'stijgend', 'bliepjes', 'gesprek', 'hartslag', 'gitaar', 'golven'.
//
//  Alle inhoud hieronder is VOORBEELD-inhoud. Vervang die door je eigen
//  skills, hobby's en ervaring.
// ================================================================

export const profiel = {
  naam: 'Jordi',
  titel: 'Demo met voorbeeldinhoud',
  intro:
    'Welkom in mijn brein. Elk neuron is een vaardigheid of passie. Hoe dikker de verbinding, ' +
    'hoe vaker ik ermee bezig ben. Links zit mijn zakelijke kant, rechts wat ik buiten werk doe.',
  contact: [],
};

export const categorieen = [
  // ---------------- ZAKELIJK (linkerhersenhelft) ----------------
  {
    id: 'ondernemen',
    naam: 'Ondernemen',
    kant: 'zakelijk',
    kleur: '#3fb6ff',
    klank: 'stijgend',
    intensiteit: 9,
    omschrijving: 'Ideeën omzetten in iets dat werkt, van eerste schets tot tevreden klant.',
    skills: [
      { naam: 'Strategie & visie', intensiteit: 8, omschrijving: 'Richting bepalen en keuzes durven maken.' },
      { naam: 'Sales & acquisitie', intensiteit: 7, omschrijving: 'Nieuwe klanten vinden en overtuigen.' },
      { naam: 'Netwerken', intensiteit: 8, omschrijving: 'Mensen verbinden en relaties onderhouden.' },
      { naam: 'Projectmanagement', intensiteit: 7, omschrijving: 'Plannen, bewaken en opleveren.', sinds: 2018 },
      { naam: 'Financiën', intensiteit: 5, omschrijving: 'Begrotingen, offertes en cijfers lezen.' },
    ],
  },
  {
    id: 'techniek',
    naam: 'Techniek & IT',
    kant: 'zakelijk',
    kleur: '#6f8cff',
    klank: 'bliepjes',
    intensiteit: 8,
    omschrijving: 'Technologie inzetten om dingen slimmer en sneller te maken.',
    skills: [
      { naam: 'Webdevelopment', intensiteit: 7, omschrijving: 'Websites en webapps bouwen.', tags: ['HTML', 'CSS', 'JavaScript'] },
      { naam: 'AI & automatisering', intensiteit: 9, omschrijving: 'Werkprocessen automatiseren met AI-tools.' },
      { naam: 'Data-analyse', intensiteit: 5, omschrijving: 'Inzicht halen uit cijfers.' },
      { naam: 'Hardware & netwerken', intensiteit: 4, omschrijving: 'Apparaten en netwerken inrichten.' },
    ],
  },
  {
    id: 'communicatie',
    naam: 'Communicatie',
    kant: 'zakelijk',
    kleur: '#36e0d0',
    klank: 'gesprek',
    intensiteit: 7,
    omschrijving: 'Helder overbrengen wat er speelt, aan klanten, collega\'s en publiek.',
    skills: [
      { naam: 'Klantcontact', intensiteit: 9, omschrijving: 'Luisteren, meedenken en verwachtingen managen.' },
      { naam: 'Presenteren', intensiteit: 7, omschrijving: 'Een verhaal vertellen dat blijft hangen.' },
      { naam: 'Schrijven', intensiteit: 6, omschrijving: 'Teksten voor web, e-mail en social media.' },
      { naam: 'Coachen', intensiteit: 5, omschrijving: 'Anderen helpen groeien.' },
    ],
  },

  // ---------------- PERSOONLIJK (rechterhersenhelft) ----------------
  {
    id: 'sport',
    naam: 'Sport',
    kant: 'persoonlijk',
    kleur: '#ffa94d',
    klank: 'hartslag',
    intensiteit: 7,
    omschrijving: 'Bewegen houdt mijn hoofd scherp.',
    skills: [
      { naam: 'Fitness', intensiteit: 7, omschrijving: 'Drie keer per week in de sportschool.' },
      { naam: 'Hardlopen', intensiteit: 6, omschrijving: 'Rondjes in de buurt en af en toe een wedstrijd.' },
      { naam: 'Wielrennen', intensiteit: 5, omschrijving: 'Lange tochten in het weekend.' },
      { naam: 'Voetbal', intensiteit: 3, omschrijving: 'Vroeger fanatiek, nu vooral kijken.' },
    ],
  },
  {
    id: 'muziek',
    naam: 'Muziek',
    kant: 'persoonlijk',
    kleur: '#ff6fb1',
    klank: 'gitaar',
    intensiteit: 6,
    omschrijving: 'Muziek staat bijna altijd aan, soms maak ik het zelf.',
    skills: [
      { naam: 'Concerten & festivals', intensiteit: 7, omschrijving: 'Live muziek is de beste energie.' },
      { naam: 'Gitaar', intensiteit: 5, omschrijving: 'Zelf geleerd, vooral akoestisch.' },
      { naam: 'Muziek produceren', intensiteit: 4, omschrijving: 'Beats en tracks maken op de laptop.' },
    ],
  },
  {
    id: 'creatief',
    naam: 'Creatief & reizen',
    kant: 'persoonlijk',
    kleur: '#b58cff',
    klank: 'golven',
    intensiteit: 5,
    omschrijving: 'Nieuwe plekken, nieuwe beelden, nieuwe smaken.',
    skills: [
      { naam: 'Reizen', intensiteit: 7, omschrijving: 'Steden en natuur ontdekken.' },
      { naam: 'Fotografie', intensiteit: 6, omschrijving: 'Vooral straat- en reisfotografie.' },
      { naam: 'Koken', intensiteit: 5, omschrijving: 'Recepten van onderweg thuis nadoen.' },
    ],
  },
];

// Extra dwarsverbindingen tussen onderwerpen die elkaar versterken.
// [id-a, id-b, sterkte 1-10]
export const verbindingen = [
  ['ondernemen', 'communicatie', 6],
  ['techniek', 'muziek', 3],
  ['sport', 'ondernemen', 2],
  ['creatief', 'communicatie', 3],
];
