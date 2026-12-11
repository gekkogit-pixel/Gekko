(function (root) {
  'use strict';
  const slots = [
    { name: 'Curta', description: 'Mini · Fácil', level: 'mini-easy' },
    { name: 'Intermediária', description: 'Clássico · Médio', level: 'medium' },
    { name: 'Exigente', description: 'Clássico · Experiente', level: 'expert' }
  ];
  const symbols = '0123456789ABCDEFG';

  function weekFor(day) {
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
  }

  function puzzleFor(week, slot, boards = root.SudokuWeeklyBoards) {
    const entries = boards[slots[slot].level];
    const epochMonday = Date.UTC(2020, 0, 6);
    const weeks = Math.floor((Date.parse(week + 'T00:00:00Z') - epochMonday) / 604800000);
    const board = entries[((weeks % entries.length) + entries.length) % entries.length];
    return {
      puzzle: Array.from(board.puzzle, value => symbols.indexOf(value)),
      solution: Array.from(board.solution, value => symbols.indexOf(value))
    };
  }

  const api = { slots, weekFor, puzzleFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SudokuWeekly = api;
})(globalThis);
