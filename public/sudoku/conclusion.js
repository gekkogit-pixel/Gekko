(() => {
  'use strict';

  const star = `<svg viewBox="0 0 64 64" aria-hidden="true" class="win-star">
    <path class="star-depth" d="M32 3 41 21 61 24v4L47 42l3 17-18-8-18 8 3-17L3 28v-4l20-3Z"/>
    <path class="star-face" d="M32 3 41 21 61 24 47 38 50 56 32 48 14 56 17 38 3 24 23 21Z"/>
    <path class="star-light" d="m32 3 0 30-9-12Zm29 21-29 9 9-12ZM32 33l-15 5-3 18Zm0 0 18 23-18-8Z"/>
    <path class="star-shade" d="m32 3 9 18-9 12Zm0 30 29-9-14 14Zm0 0 0 15-18 8ZM3 24l29 9-15 5Z"/>
    <path class="star-edge" d="M4 24.5 23.5 22 32 4.5M42 22l17 2.5M18 39l-2.5 14"/>
  </svg>`;

  function prizeStar(index) {
    const id = 'prize-' + index;
    const rim = 'M50 5Q51.2 5 52.1 6.9L64.9 33.1 94.1 37.5Q97 37.9 95 40L73.9 60.7 78.9 89.5Q79.4 92.5 76.8 91.2L50 77.4 23.2 91.2Q20.6 92.5 21.1 89.5L26.1 60.7 5 40Q3 37.9 5.9 37.5L35.1 33.1 47.9 6.9Q48.8 5 50 5Z';
    const face = 'M50 13 61.7 38.2 88 41.5 68.1 59.2 73.3 84.6 50 71.9 26.7 84.6 31.9 59.2 12 41.5 38.3 38.2Z';
    return `<svg class="win-star prize-star" viewBox="0 0 100 106" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-rim" x2=".75" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#fffbd6"/><stop offset=".27" stop-color="#ffe89b"/><stop offset=".50" stop-color="#b56512"/>
          <stop offset=".69" stop-color="#fff3b7"/><stop offset="1" stop-color="#a96518"/>
        </linearGradient>
        <linearGradient id="${id}-gold" x1=".15" x2=".82" y2="1">
          <stop stop-color="#fff3a5"/><stop offset=".43" stop-color="#ffca43"/><stop offset=".76" stop-color="#e99616"/><stop offset="1" stop-color="#a95109"/>
        </linearGradient>
        <linearGradient id="${id}-shine"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".53" stop-color="#fffeed" stop-opacity=".83"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <clipPath id="${id}-clip"><path d="${rim}"/></clipPath>
      </defs>
      <path class="prize-socket" d="${rim}"/>
      <g class="prize-metal">
        <path d="${rim}" transform="translate(0 5)" fill="#955510" stroke="#683c17" stroke-width="2.6"/>
        <path d="${rim}" fill="url(#${id}-rim)" stroke="#ffdd84" stroke-width="1.3"/>
        <path d="${face}" fill="url(#${id}-gold)"/>
        <path d="M50 13 50 52 38.3 38.2Z" fill="#fff6bc"/>
        <path d="M50 13 61.7 38.2 50 52Z" fill="#ffc343"/>
        <path d="M61.7 38.2 88 41.5 50 52Z" fill="#ffe98e"/>
        <path d="M88 41.5 68.1 59.2 50 52Z" fill="#eda221"/>
        <path d="M68.1 59.2 73.3 84.6 50 52Z" fill="#b76816"/>
        <path d="M73.3 84.6 50 71.9 50 52Z" fill="#ea9c24"/>
        <path d="M50 71.9 26.7 84.6 50 52Z" fill="#ca7a19"/>
        <path d="M26.7 84.6 31.9 59.2 50 52Z" fill="#ffe17b"/>
        <path d="M12 41.5 38.3 38.2 50 52Z" fill="#fff0a1"/>
        <path d="m9 39 27.5-4.2L49 8m2 6v35m1.5 3L83 42.5" fill="none" stroke="#fffbd1" stroke-width="1.2" stroke-linecap="round"/>
        <g clip-path="url(#${id}-clip)"><path class="prize-glint" d="M-60 0h25l-40 106h-25Z" fill="url(#${id}-shine)"/></g>
      </g>
    </svg>`;
  }

  function mount() {
    const dialog = document.createElement('dialog');
    dialog.id = 'win-dialog';
    dialog.setAttribute('aria-labelledby', 'win-title');
    dialog.innerHTML = `
      <h2 id="win-title" tabindex="-1" autofocus>Muito bem pensado!</h2>
      <p id="win-personal-best" class="win-personal-best" hidden>Novo recorde pessoal!</p>
      <div id="win-stars" class="win-stars" role="img">${[0, 1, 2].map(prizeStar).join('')}</div>
      <dl id="win-stats" class="win-stats"></dl>
      <p id="win-wall-time" hidden></p>
      <p id="win-comparison" class="win-comparison" role="status" hidden></p>
      <p id="win-target" hidden></p>
      <div id="win-rank-entry"></div>
      <div class="win-actions">
        <button class="primary mode-button" id="play-again" type="button">Novo jogo</button>
        <button class="primary mode-button" id="win-weekly" type="button" hidden>Ver trilha semanal</button>
        <button class="primary mode-button" id="win-share-result" type="button">Compartilhar resultado</button>
        <form method="dialog"><button class="primary mode-button" value="board">Ver meu tabuleiro</button></form>
      </div>
      <button class="secondary win-ranking" id="win-ranking" type="button" hidden>Ver ranking</button>
    `;
    document.body.append(dialog);
    return dialog;
  }

  function showResult({ time, mistakes, hintsUsed, wallTime, personalBest = false }) {
    const dialog = document.getElementById('win-dialog');
    const stars = window.SudokuStats.starsFor(mistakes, hintsUsed ?? 0);
    dialog.querySelector('#win-personal-best').hidden = !personalBest;
    const rating = dialog.querySelector('#win-stars');
    rating.setAttribute('aria-label', `${stars} de 3 estrelas`);
    [...rating.children].forEach((shape, index) => {
      shape.classList.toggle('earned', index < stars);
      shape.style.setProperty('--star-index', index);
    });
    const stats = [['Tempo ativo', time], ['Erros', mistakes]];
    if (hintsUsed != null) stats.push(['Dicas usadas', hintsUsed]);
    dialog.querySelector('#win-stats').replaceChildren(...stats.map(([label, value]) => {
      const metric = document.createElement('div');
      const name = document.createElement('dt');
      const number = document.createElement('dd');
      name.textContent = label;
      number.textContent = value;
      metric.append(name, number);
      return metric;
    }));
    showWallTime(wallTime);
  }

  function showWallTime(time) {
    const output = document.getElementById('win-wall-time');
    output.hidden = time == null;
    output.textContent = time == null ? '' : `Tempo corrido: ${time} (inclui pausas).`;
  }

  function showComparison(comparison) {
    const output = document.getElementById('win-comparison');
    output.hidden = !comparison;
    output.replaceChildren();
    if (!comparison) return;
    if (comparison.status === 'ready') {
      const percentage = document.createElement('strong');
      percentage.textContent = `${comparison.percent}%`;
      output.append('Seu tempo ativo foi mais rápido que o de ', percentage,
        ` das ${comparison.total} outras partidas elegíveis deste tabuleiro (sem erros nem dicas).`);
      return;
    }
    if (comparison.status === 'insufficient') {
      output.textContent = `${comparison.total} de ${comparison.minimum} outras partidas elegíveis para mostrar a comparação neste tabuleiro.`;
      return;
    }
    output.textContent = {
      pending: 'Comparando seu tempo…',
      ineligible: 'Ranking e comparação exigem uma partida sem erros e sem dicas.',
      replay: 'Seu primeiro resultado neste tabuleiro é o que conta para a comparação.',
      unavailable: 'A comparação de tempo está indisponível nesta partida.'
    }[comparison.status] ?? '';
  }

  function smallStars(count) {
    const strip = document.createElement('span');
    strip.className = 'weekly-stars';
    strip.setAttribute('aria-hidden', 'true');
    strip.innerHTML = star.repeat(3);
    [...strip.children].forEach((item, index) => item.classList.toggle('earned', index < count));
    return strip;
  }

  window.SudokuConclusion = { mount, showResult, showWallTime, showComparison, smallStars };
})();
