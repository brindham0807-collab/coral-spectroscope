/**
 * Coral Spectroscope — entry point.
 *
 * Boots the application shell against the canvas and UI root declared in
 * index.html. Everything else lives behind Game.
 */

import './styles/main.css';
import { Game } from './core/Game.js';

function boot() {
  const canvas = document.getElementById('stage');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) {
    console.error('Coral Spectroscope: expected #stage canvas and #ui-root in the document.');
    return;
  }

  // The small-window advisory is CSS-driven; dismissing it is the only
  // behaviour it needs, and it stays dismissed for the session.
  const notice = document.getElementById('viewport-notice');
  const dismiss = document.getElementById('viewport-dismiss');
  if (notice && dismiss) {
    dismiss.addEventListener('click', () => notice.classList.add('is-dismissed'));
  }

  const game = new Game(canvas, uiRoot);
  game.start();

  // Expose for debugging and for the automated smoke checks; harmless in
  // production and the only global this project creates.
  window.coralSpectroscope = game;

  // Vite HMR: tear the old shell down so listeners never accumulate.
  if (import.meta.hot) {
    import.meta.hot.dispose(() => game.destroy());
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
