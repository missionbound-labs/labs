// Run in the head so a saved preference applies before the first paint.
(() => {
  const key = 'bee-theme';
  const root = document.documentElement;
  const pageTheme = root.dataset.theme || 'dark';
  const modes = { auto: 'By page', dark: 'Dark', light: 'Light' };
  let picker;

  function apply(value) {
    const mode = Object.hasOwn(modes, value) ? value : 'auto';
    root.dataset.theme = mode === 'auto' ? pageTheme : mode;
    if (!picker) return;
    picker.querySelector('.theme-button').title = 'Theme · ' + modes[mode];
    for (const option of picker.querySelectorAll('[data-choice]')) {
      option.setAttribute('aria-pressed', String(option.dataset.choice === mode));
    }
  }

  function load() {
    try {
      apply(localStorage.getItem(key));
    } catch {
      apply('auto');
    }
  }

  load();
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) load();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) load();
  });
  document.addEventListener('DOMContentLoaded', () => {
    picker = document.querySelector('.theme-picker');
    picker.innerHTML = `
      <button class="theme-button" type="button" aria-label="Theme" aria-expanded="false" aria-controls="theme-options">
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/>
          <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/>
        </svg>
      </button>
      <div id="theme-options" class="theme-menu" role="group" aria-label="Choose a theme" hidden>
        <span>Theme</span>
        <button data-choice="dark">Dark</button>
        <button data-choice="light">Light</button>
        <button data-choice="auto" aria-describedby="theme-rule">By page</button>
        <small id="theme-rule">Dark for home and labs. Light for reading.</small>
      </div>`;
    const button = picker.querySelector('.theme-button');
    const panel = picker.querySelector('#theme-options');
    function toggle(open) {
      panel.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    }
    button.onclick = () => toggle(panel.hidden);
    panel.onclick = (event) => {
      const choice = event.target.closest('[data-choice]')?.dataset.choice;
      if (!choice) return;
      apply(choice);
      try {
        localStorage.setItem(key, choice);
      } catch {
        /* Storage is optional. */
      }
      toggle(false);
      button.focus({ preventScroll: true });
    };
    picker.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) {
        toggle(false);
        button.focus();
      }
    });
    for (const type of ['click', 'focusin']) {
      document.addEventListener(type, (event) => {
        if (!picker.contains(event.target)) toggle(false);
      });
    }
    load();
  });
})();
