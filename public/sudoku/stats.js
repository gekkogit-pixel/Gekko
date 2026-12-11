(function (root) {
  'use strict';

  const PREFIX = 'sudoku-pausa-win-v1:';
  const starsFor = (mistakes, hintsUsed) => {
    const breaks = mistakes + hintsUsed;
    return breaks === 0 ? 3 : breaks <= 2 ? 2 : 1;
  };

  function createStore(getStorage) {
    const sessionWins = new Map();

    function record({ id, level, seconds, mistakes, hints, difficultyRating, date, practice, weekly }) {
      const key = PREFIX + id;
      const hintsUsed = date ? 0 : 3 - hints;
      const win = { level, seconds, clean: mistakes === 0, mistakes, hintsUsed,
        completedAt: Date.now(), stars: starsFor(mistakes, hintsUsed) };
      if (date) Object.assign(win, { date, practice: Boolean(practice) });
      if (weekly) win.weekly = weekly;
      if (Number.isFinite(difficultyRating?.score) && Number.isInteger(difficultyRating.version)) {
        win.difficultyRating = difficultyRating;
      }
      try {
        const storage = getStorage();
        const previous = storage.getItem(key);
        if (previous === null || (date && practice && !JSON.parse(previous).practice)) {
          storage.setItem(key, JSON.stringify(win));
        }
      } catch {
        if (!sessionWins.has(key) || practice) sessionWins.set(key, win);
      }
    }

    function storedWins() {
      const wins = new Map(sessionWins);
      try {
        const storage = getStorage();
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (!key?.startsWith(PREFIX)) continue;
          try { wins.set(key, JSON.parse(storage.getItem(key))); }
          catch { /* Ignora um registro inválido. */ }
        }
      } catch { /* Usa as vitórias desta sessão se o armazenamento estiver bloqueado. */ }

      return [...wins.values()];
    }

    function forLevel(level) {
      let bestSeconds = null;
      let bestUnaided = null;
      let cleanWins = 0;
      const recent = [];
      let totalWins = 0;
      for (const win of storedWins()) {
        if (win?.date || win?.weekly || win?.level !== level || !Number.isFinite(win.seconds) || win.seconds < 0) continue;
        totalWins++;
        if (bestSeconds === null || win.seconds < bestSeconds) bestSeconds = win.seconds;
        if (win.clean === true) cleanWins++;
        if (win.clean === true && win.hintsUsed === 0 && (bestUnaided === null || win.seconds < bestUnaided)) bestUnaided = win.seconds;
        if (Number.isFinite(win.completedAt)) recent.push(win);
      }
      const lastTen = recent.sort((a, b) => b.completedAt - a.completedAt).slice(0, 10).map(win => win.seconds).sort((a, b) => a - b);
      const middle = Math.floor(lastTen.length / 2);
      const median = !lastTen.length ? null : lastTen.length % 2 ? lastTen[middle] : (lastTen[middle - 1] + lastTen[middle]) / 2;
      return { bestSeconds, bestUnaided, cleanWins, totalWins, median, recentCount: lastTen.length };
    }

    function dailyHistory(limit = 12) {
      return storedWins()
        .filter(win => typeof win?.date === 'string' && Number.isFinite(win.completedAt) && Number.isFinite(win.seconds))
        .sort((a, b) => b.completedAt - a.completedAt)
        .slice(0, limit);
    }

    return { record, forLevel, dailyHistory };
  }

  const api = { createStore, starsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SudokuStats = api;
})(globalThis);
