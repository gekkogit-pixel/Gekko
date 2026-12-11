(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const dateFrom = key => new Date(key + 'T00:00:00Z');
  const dateKey = date => date.toISOString().slice(0, 10);
  const locale = 'pt-BR';
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' });
  const labels = { done: 'Concluído', progress: 'Em andamento', free: 'Disponível', future: 'Data futura' };
  const markers = { done: '✓', progress: '◐', free: '○', future: '' };

  function create({ today, getGame, play, ranking }) {
    const dialog = $('daily-dialog');
    const days = $('calendar-days');
    let selected;
    let shownFor;

    function render(returnFocus = false) {
      shownFor = today();
      const month = selected.slice(0, 7);
      const first = dateFrom(month + '-01');
      $('calendar-month').textContent = monthLabel.format(first);
      $('calendar-next').disabled = month >= shownFor.slice(0, 7);
      $('calendar-prev').disabled = month === '1000-01';
      $('calendar-today').hidden = selected === shownFor;
      const items = Array.from({ length: first.getUTCDay() }, () => document.createElement('span'));
      let chosenGame;
      let chosenButton;
      for (const day = new Date(first); day.getUTCMonth() === first.getUTCMonth(); day.setUTCDate(day.getUTCDate() + 1)) {
        const key = dateKey(day);
        const game = key <= shownFor ? getGame(key, shownFor) : null;
        const status = key > shownFor ? 'future' : game?.completed ? 'done' : game ? 'progress' : 'free';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'calendar-day';
        button.dataset.date = key;
        button.dataset.status = status;
        button.disabled = status === 'future';
        button.tabIndex = key === selected ? 0 : -1;
        button.setAttribute('aria-pressed', String(key === selected));
        if (key === shownFor) button.setAttribute('aria-current', 'date');
        button.setAttribute('aria-label', `${key === shownFor ? 'Hoje, ' : ''}${fullDate.format(day)}. ${labels[status]}`);
        const mark = document.createElement('span');
        mark.textContent = markers[status];
        mark.setAttribute('aria-hidden', 'true');
        button.append(String(day.getUTCDate()), mark);
        button.addEventListener('click', () => { selected = key; render(true); });
        if (key === selected) {
          chosenGame = game;
          chosenButton = button;
        }
        items.push(button);
      }
      days.replaceChildren(...items);
      if (returnFocus) chosenButton?.focus({ preventScroll: true });

      const past = selected !== shownFor;
      const status = chosenGame?.completed ? 'done' : chosenGame ? 'progress' : 'free';
      $('calendar-detail').textContent = `${past ? fullDate.format(dateFrom(selected)) : 'Hoje'} · ${labels[status]}. ${past ? 'Treino fora do ranking.' : 'O ranking fecha à meia-noite de Brasília.'}`;
      $('calendar-play').textContent = chosenGame?.completed ? 'Ver tabuleiro'
        : past ? chosenGame ? 'Continuar treino' : 'Jogar como treino'
        : chosenGame ? 'Continuar desafio' : 'Jogar desafio de hoje';
      $('calendar-replay').hidden = !past || !chosenGame?.completed;
      $('calendar-ranking').textContent = past ? 'Ver ranking encerrado' : 'Ver ranking de hoje';
    }

    function moveMonth(delta) {
      const month = dateFrom(selected.slice(0, 7) + '-01');
      month.setUTCMonth(month.getUTCMonth() + delta);
      const key = dateKey(month);
      selected = key.slice(0, 7) === today().slice(0, 7) ? today() : key;
      render();
    }

    $('calendar-prev').addEventListener('click', () => moveMonth(-1));
    $('calendar-next').addEventListener('click', () => moveMonth(1));
    $('calendar-today').addEventListener('click', () => { selected = today(); render(true); });
    $('calendar-play').addEventListener('click', () => play(selected));
    $('calendar-replay').addEventListener('click', () => play(selected, true));
    $('calendar-ranking').addEventListener('click', () => ranking(selected));
    days.addEventListener('keydown', event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!step) return;
      event.preventDefault();
      const day = dateFrom(selected);
      day.setUTCDate(day.getUTCDate() + step);
      const next = dateKey(day);
      if (next < '1000-01-01' || next > today()) return;
      selected = next;
      render(true);
    });

    return {
      open(date = today()) {
        selected = date;
        render();
        if (!dialog.open) dialog.showModal();
        days.querySelector('[aria-pressed="true"]')?.focus();
      },
      refresh() {
        if (dialog.open && shownFor !== today()) render(days.contains(document.activeElement));
      }
    };
  }

  window.SudokuCalendar = { create };
})();
