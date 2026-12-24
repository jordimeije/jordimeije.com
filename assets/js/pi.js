// Typ de decimalen van pi; bij de eerste fout zie je hoe ver je kwam.
const PI = '1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679821480865132823066470938446095505822317253594081284811174502841027019385211055596446229489549303819644288109756659334461284756482337867831652712019091';

// root = de pagina of het stuk pagina met het spel; onDigit(cijfer, goed) is er voor het geluid.
export function playPi(root, onDigit = () => {}) {
  const [input, digits, score] = ['#pi', '#digits', '#score'].map((s) => root.querySelector(s));
  let best = 0, done = false, had = 0;
  const count = (v) => `${v} ${v === 1 ? 'decimal' : 'decimals'}`;
  function reset() { done = false; had = 0; digits.textContent = '3.'; score.textContent = ''; }

  input.addEventListener('input', () => {
    let typed = input.value.replace(/\D/g, '');
    if (done) { typed = typed.slice(-1); input.value = typed; reset(); }
    let n = 0;
    while (n < typed.length && typed[n] === PI[n]) n++;
    digits.textContent = '3.' + PI.slice(0, n);
    best = Math.max(best, n);
    if (n > had) onDigit(+PI[n - 1], true);
    had = n;
    if (n < typed.length && n < PI.length) {
      const wrong = document.createElement('i');
      wrong.textContent = typed[n];
      digits.append(wrong);
      done = true;
      input.value = '';
      onDigit(+typed[n], false);
      score.textContent = `You got ${count(n)}. Next was ${PI[n]}. Your best here: ${best}.`;
    } else score.textContent = n === PI.length ? 'That is all this page knows. Impressive!' : n ? `${count(n)} so far` : '';
  });
  root.querySelector('#try').addEventListener('submit', (e) => e.preventDefault());
}
