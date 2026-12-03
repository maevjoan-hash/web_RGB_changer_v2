// --- ПРЕВКЛЮЧВАТЕЛ НА РАЗДЕЛИТЕ В ДЯСНАТА КОЛОНА ---
// Показва се един раздел наведнъж („Подсветка“, „Бутони“…). Избраният раздел получава „focusin“, за да
// го отбележи rgb.js като активна колона – така кликовете по устройството отиват към него.
(() => {
  const buttons = Array.from(document.querySelectorAll('[data-section-switch] [data-section]'));
  if (buttons.length === 0) return;

  const columnFor = (button) => document.querySelector(`.settings-column[data-column="${button.dataset.section}"]`);

  const select = (selected, notify = true) => {
    buttons.forEach((button) => {
      const isSelected = button === selected;
      const column = columnFor(button);
      button.setAttribute('aria-selected', String(isSelected));
      button.tabIndex = isSelected ? 0 : -1;
      if (column) {
        column.hidden = !isSelected;
        column.id = column.id || `section-${button.dataset.section}`;
        column.setAttribute('role', 'tabpanel');
        button.setAttribute('aria-controls', column.id);
      }
    });
    const column = columnFor(selected);
    if (notify && column) column.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  };

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(button));
    // Стрелките сменят раздела, както в табовете
    button.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = buttons[(index + step + buttons.length) % buttons.length];
      select(next);
      next.focus();
    });
  });

  select(buttons[0], false);
})();
