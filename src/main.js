import './styles/main.css';
import './styles/tokens.css';
import './styles/components.css';
import './styles/menu.css';
import './styles/gamenus.css';
import './styles/hud.css';
import './styles/responsive.css';
import { Game } from './game/Game.js';
import { hydrateIcons } from './ui/icons.js';

function boot() {
  hydrateIcons(document);
  const canvas = document.getElementById('game-canvas');
  try {
    const game = new Game(canvas);
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        if (game.state === 'PLAYING') game.pauseRun(true);
      },
      false,
    );
  } catch (err) {
    console.error('[PelicanCityRide] failed to start WebGL scene', err);
    document.getElementById('boot-screen')?.classList.add('done');
    const errEl = document.getElementById('webgl-error');
    if (errEl) errEl.hidden = false;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
