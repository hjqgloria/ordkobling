import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import App from './App';
import { GAMES, SITE_NAME } from './games';

function open(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('App', () => {
  afterEach(cleanup);

  it('lists every game on the front page', () => {
    open('/');
    for (const game of GAMES) {
      expect(screen.getByText(`Dagens ${game.title}`).getAttribute('href')).toBe(`/${game.slug}`);
    }
  });

  it('shows the front page for an unknown path', () => {
    open('/finnes-ikke');
    expect(screen.getByText(SITE_NAME)).toBeTruthy();
  });

  it('opens Ordkobling on its path, with a way back', async () => {
    open('/ordkobling');
    expect(await screen.findByText('ORDKOBLING')).toBeTruthy();
    expect(screen.getByText('‹ Alle spill').getAttribute('href')).toBe('/');
    expect(document.title).toBe('Ordkobling');
  });

  it('opens Ordbrikker on its path', async () => {
    open('/ordbrikker/');
    expect(await screen.findByText('ORDBRIKKER')).toBeTruthy();
    expect(screen.getByText('Start dagens brett')).toBeTruthy();
  });
});
