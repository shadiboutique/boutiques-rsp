import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './theme-light.css';
import './responsive-polish.css';
import {applyTheme, getTheme} from './lib/theme';

applyTheme(getTheme());

// After a new deploy an open app may ask for an old file: reload once to get the new version
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('chunk_reload_at') || 0);
  if (Date.now() - last > 60_000) {
    event.preventDefault();
    sessionStorage.setItem('chunk_reload_at', String(Date.now()));
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(<App />);
