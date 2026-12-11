(() => {
  const game = document.querySelector('.sudoku-game');
  const module = game.closest('.sudoku-module');
  const root = document.documentElement;

  // Native modal dialogs use viewport coordinates, including when the game scrolls.
  const positionDialogs = () => {
    const bounds = game.getBoundingClientRect();
    const top = Math.max(0, bounds.top);
    const height = Math.max(0, Math.min(root.clientHeight, bounds.bottom) - top);
    root.style.setProperty('--frame-top', top + 'px');
    root.style.setProperty('--frame-left', bounds.left + 'px');
    root.style.setProperty('--frame-width', bounds.width + 'px');
    root.style.setProperty('--frame-height', height + 'px');
  };
  new ResizeObserver(positionDialogs).observe(game);
  window.addEventListener('scroll', positionDialogs, { passive: true });
  window.addEventListener('resize', positionDialogs);
  positionDialogs();

  if (window.parent === window) {
    const desktop = window.matchMedia('(min-width: 768px)');
    const setDesktopLayout = () => game.toggleAttribute('data-fit-viewport', desktop.matches);
    desktop.addEventListener('change', setDesktopLayout);
    setDesktopLayout();
    return;
  }

  // Permite ao portal ajustar a altura do iframe à largura disponível.
  let lastHeight = 0;
  const reportSize = () => {
    const height = Math.ceil(module.getBoundingClientRect().height);
    if (height !== lastHeight) {
      lastHeight = height;
      // Somente dimensões públicas; nenhum dado da partida é transmitido.
      window.parent.postMessage({ type: 'sudoku:resize', height }, '*');
    }
  };
  new ResizeObserver(reportSize).observe(module);
  reportSize();
})();
