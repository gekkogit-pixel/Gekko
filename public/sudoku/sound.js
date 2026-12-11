(() => {
  'use strict';

  const sounds = {
    correct: new Audio('sounds/casa-certa.wav'),
    mistake: new Audio('sounds/casa-incorreta.wav'),
    noteAdd: new Audio('sounds/marcar-nota.wav'),
    noteRemove: new Audio('sounds/desmarcar-nota.wav'),
    symbolComplete: new Audio('sounds/simbolo-completo.wav'),
    victory: new Audio('sounds/vitoria-torcida.wav')
  };
  for (const sound of Object.values(sounds)) sound.preload = 'auto';

  let playing;
  let enabled = true;
  window.setSudokuSoundEnabled = value => {
    enabled = value;
    if (!enabled) playing?.pause();
  };
  window.playSudokuSound = async cue => {
    const sound = sounds[cue];
    if (!sound || !enabled) return;

    try {
      playing?.pause();
      playing = sound;
      sound.currentTime = 0;
      await sound.play();
    } catch {
      // O jogo continua se o navegador bloquear ou interromper o áudio.
    }
  };
})();
