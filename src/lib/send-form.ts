// Sends forms without leaving the page. If this doesn't run, the form still posts normally.
export function sendForms() {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[action="/api/form"]:not([data-ready])')) {
    form.dataset.ready = '';
    const status = form.querySelector<HTMLElement>('.status')!;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const missing = [...form.querySelectorAll<HTMLElement>('[data-need-one]')].find((set) => !set.querySelector(':checked'));
      if (missing) {
        status.textContent = 'Please choose at least one answer for each question marked *.';
        missing.querySelector('input')?.focus();
        return;
      }
      const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
      button.disabled = true;
      status.textContent = '';
      try {
        const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        const answer = await res.json() as { message?: string; next?: string };
        if (!res.ok) throw new Error(answer.message);
        if (answer.next) { location.href = answer.next; return; }
        const thanks = document.createElement('p');
        thanks.className = 'sent';
        thanks.tabIndex = -1;
        thanks.setAttribute('role', 'status');
        thanks.textContent = form.dataset.thanks ?? 'Thank you.';
        form.replaceWith(thanks);
        thanks.focus();
      } catch (e) {
        status.textContent = (e instanceof Error && !(e instanceof TypeError) && e.message) || 'Sorry, that didn’t send. Please try again in a minute.';
        button.disabled = false;
      }
    });
  }
}
