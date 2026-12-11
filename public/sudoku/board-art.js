(() => {
  const svgNS = 'http://www.w3.org/2000/svg';
  function shape(tag, attributes) {
    const element = document.createElementNS(svgNS, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  }

  function miniature(grid, puzzle, values) {
    const { size, boxRows, boxCols } = grid;
    const svg = shape('svg', { viewBox: `-0.2 -0.2 ${size + 0.4} ${size + 0.4}`, class: 'grid-miniature', 'aria-hidden': true });
    if (puzzle) {
      const clues = [], entries = [];
      puzzle.forEach((clue, i) => {
        const square = `M${i % size} ${Math.floor(i / size)}h1v1h-1Z`;
        if (clue) clues.push(square);
        else if (values?.[i]) entries.push(square);
      });
      svg.append(shape('path', { d: clues.join(''), class: 'miniature-clues' }),
        shape('path', { d: entries.join(''), class: 'miniature-entries' }));
    }
    const fine = [], blocks = [];
    for (let i = 1; i < size; i++) {
      (i % boxCols ? fine : blocks).push(`M${i} 0v${size}`);
      (i % boxRows ? fine : blocks).push(`M0 ${i}h${size}`);
    }
    svg.append(shape('path', { d: fine.join(''), class: 'miniature-lines' }),
      shape('path', { d: blocks.join(''), class: 'miniature-blocks' }),
      shape('rect', { x: 0, y: 0, width: size, height: size, rx: .26, class: 'miniature-frame' }));
    return svg;
  }

  function cornerBurst(x, y, signX, signY, delay) {
    const group = shape('g', { transform: `translate(${x} ${y}) scale(${signX} ${signY})` });
    for (let i = 0; i < 26; i++) {
      const angle = (7 + (i * 29) % 78) * Math.PI / 180;
      const distance = 17 + (i * 11) % 39;
      const chip = shape('rect', { x: -.55, y: -1, width: 1.05 + (i % 3) * .34, height: 2.1 + (i % 4) * .45, rx: i % 5 === 0 ? .8 : .22, class: 'victory-chip' });
      chip.style.setProperty('--flight-x', Math.cos(angle) * distance + 'px');
      chip.style.setProperty('--flight-y', Math.sin(angle) * distance + 'px');
      chip.style.setProperty('--twist', (i % 2 ? 1 : -1) * (42 + i * 29) + 'deg');
      chip.style.animationDelay = (delay + (i % 3) * 52) + 'ms';
      group.append(chip);
    }
    return group;
  }

  async function traceVictory(board, lastIndex) {
    const svg = shape('svg', { class: 'victory-trace', viewBox: '0 0 100 100', 'aria-hidden': true });
    const cell = board.querySelector(`.cell[data-index="${lastIndex}"]`);
    const bounds = board.getBoundingClientRect();
    const last = cell?.getBoundingClientRect();
    const cx = last && bounds.width ? (last.x + last.width / 2 - bounds.x) / bounds.width * 100 : 50;
    const cy = last && bounds.height ? (last.y + last.height / 2 - bounds.y) / bounds.height * 100 : 50;
    const ripple = shape('g', { transform: `translate(${cx} ${cy})` });
    ripple.append(shape('circle', { r: 1, class: 'victory-wave' }));
    svg.append(ripple);
    const perimeter = 'M50 1.45H96.2Q98.55 1.45 98.55 3.8V96.2Q98.55 98.55 96.2 98.55H3.8Q1.45 98.55 1.45 96.2V3.8Q1.45 1.45 3.8 1.45Z';
    for (const layer of ['halo', 'ink', 'light', 'comet']) {
      svg.append(shape('path', { class: 'victory-rail rail-' + layer, d: perimeter, pathLength: 1 }));
    }
    svg.append(cornerBurst(97, 3, -1, 1, 180), cornerBurst(97, 97, -1, -1, 380),
      cornerBurst(3, 97, 1, -1, 620), cornerBurst(3, 3, 1, 1, 850));
    board.append(svg);
    try {
      await svg.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: .91 }, { opacity: .45 }],
        { duration: 1460, fill: 'both' }).finished;
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      svg.remove();
    }
  }

  window.SudokuArt = { miniature, traceVictory };
})();
