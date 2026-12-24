// Het contactformulier. GitHub Pages kan zelf geen mail versturen; FormSubmit stuurt het bericht door naar dit adres.
const TO = 'info@jordimeije.com';

// done() mag het bedankje zelf tonen (in 3D vliegt de brief weg); anders komt het in de plaats van het formulier.
export function contactForm(form, { done } = {}) {
  const status = form.querySelector('output'), button = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    button.disabled = true;
    status.className = ''; status.textContent = 'Sending…';
    try {
      const r = await fetch(`https://formsubmit.co/ajax/${TO}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...data, _subject: `Message from ${data.name} via jordimeije.com`, _template: 'box' }),
      });
      const answer = await r.json();
      if (!r.ok || String(answer.success) !== 'true') throw new Error(answer.message);
      form.reset();
      status.textContent = '';
      if (done) done(); else {
        const thanks = Object.assign(document.createElement('p'), { className: 'sent', tabIndex: -1, textContent: 'Your message is on its way. I will reply by email.' });
        form.replaceWith(thanks); thanks.focus();
      }
    } catch (err) {
      console.warn('Bericht niet verstuurd:', err);
      const mail = Object.assign(document.createElement('a'), {
        href: `mailto:${TO}?subject=${encodeURIComponent('Message via jordimeije.com')}&body=${encodeURIComponent(data.message)}`, textContent: `email me at ${TO}`,
      });
      status.className = 'bad';
      status.replaceChildren('Your message was not sent. Your text is still here: try again, or ', mail, '.');
    } finally { button.disabled = false; }
  });
}
