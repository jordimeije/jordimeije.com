// Het spelletje van Happy Doomsday: kies de weekdag bij een datum. Gebruikt door de projectpagina en door het boek in 3D.
const ASK = ['1969-07-20', '1989-11-09', '1903-12-17', '1961-04-12', '1957-10-04', '2002-01-01', '2007-01-09', '1930-07-13', '1889-03-31'];   // dezelfde datums als in de app (Stories in core/Model.kt)
const say = (iso, how) => new Date(iso).toLocaleDateString('en-US', { ...how, timeZone: 'UTC' });

// answered(dag, goed) is er voor het geluid in 3D; dag 0 is zondag.
export function playDays(root, answered = () => {}) {
  const [ask, days, told] = ['#ask', '#days', '#told'].map((s) => root.querySelector(s));
  let at = 0, done = false;
  const show = () => { ask.textContent = `What day was ${say(ASK[at], { dateStyle: 'long' })}?`; };
  days.replaceChildren(...Array.from({ length: 7 }, (_, d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = say(`2023-01-0${d + 1}`, { weekday: 'short' });            // 1 januari 2023 was een zondag
    b.addEventListener('click', () => {
      if (done) {                                  // na een antwoord gaat elke toets door naar de volgende datum
        at = (at + 1) % ASK.length; done = false; told.textContent = ''; show();
        for (const x of days.children) x.className = '';
        return;
      }
      const right = new Date(ASK[at]).getUTCDay();
      days.children[right].className = 'right';
      if (d !== right) b.className = 'wrong';
      told.textContent = `${d === right ? 'Right, it' : 'It'} was a ${say(ASK[at], { weekday: 'long' })}. Tap any day for the next date.`;
      done = true;
      answered(d, d === right);
    });
    return b;
  }));
  show();
}
